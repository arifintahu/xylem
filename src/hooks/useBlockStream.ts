import { useEffect } from 'react';
import { BlockNotFoundError, createPublicClient, webSocket } from 'viem';
import type { Block, Transaction } from 'viem';
import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';
import { getHttpClient } from '../lib/client';
import { initialBlockNumbers } from '../lib/blockRange';
import { isChainReset, nextResetState } from '../lib/resetDetector';
import type { SeenBlock } from '../lib/resetDetector';
import { nextStatus } from '../lib/streamStatus';
import type { StreamEvent } from '../lib/streamStatus';
import { queryClient } from '../lib/queryClient';
import { useArtifactStore } from '../store/artifactStore';
import { clearCapabilities } from '../rpc/capabilities';

const POLL_MS = 2000;

const messageOf = (e: unknown): string => (e instanceof Error ? e.message.split('\n')[0] : String(e));

export const useBlockStream = () => {
  const { activeNetworkId, getActiveNetwork } = useNetworkStore();

  useEffect(() => {
    const network = getActiveNetwork();
    if (!network) return;

    const store = useBlockStore;
    store.getState().reset();

    const http = getHttpClient(network);
    const wsClient = network.wsUrl.startsWith('ws')
      ? createPublicClient({ transport: webSocket(network.wsUrl) })
      : null;

    let cancelled = false;
    let wsFailed = !wsClient; // once true, the WebSocket transport is not used again
    let lastSeen: SeenBlock | null = null;
    let unwatch: (() => void) | null = null;
    let loading = false;
    let polling = false;

    const dispatch = (event: StreamEvent, error?: string) => {
      if (cancelled) return;
      const { status, lastError, setStatus } = store.getState();
      const next = nextStatus(status, event);
      let nextError: string | null;
      if (event.type === 'rpc-ok') {
        // Keep the WebSocket error on hover while polling because of it; clear it on leaving 'disconnected'.
        nextError = wsFailed && status !== 'disconnected' ? lastError : null;
      } else if (event.type === 'ws-error' && status === 'disconnected') nextError = lastError;
      else nextError = error ?? null;
      if (next !== status || nextError !== lastError) setStatus(next, nextError);
    };

    // An HTTP success only decides the status when the WebSocket is not (or no longer) the live transport.
    const httpOk = () => {
      const { status } = store.getState();
      if (wsFailed || status === 'disconnected') dispatch({ type: 'rpc-ok', via: 'http' });
    };

    const ingest = (block: Block, maxTxs: number) => {
      if (cancelled || block.number === null || block.hash === null) return;
      const s = store.getState();
      s.addBlock(block);
      if (block.transactions.length > 0) {
        s.addTransactions((block.transactions as unknown as Transaction[]).slice(0, maxTxs));
      }
      if (!lastSeen || block.number > lastSeen.number) {
        lastSeen = { number: block.number, hash: block.hash };
      }
    };

    const loadInitial = async () => {
      if (loading) return;
      loading = true;
      const epoch = store.getState().epoch;
      try {
        const latest = await http.getBlockNumber({ cacheTime: 0 });
        const [blocks, gasPrice] = await Promise.all([
          Promise.all(initialBlockNumbers(latest).map((n) => http.getBlock({ blockNumber: n, includeTransactions: true }))),
          http.getGasPrice(),
        ]);
        if (cancelled || store.getState().epoch !== epoch) return;
        for (const block of blocks) ingest(block as unknown as Block, 20); // ascending, so the newest ends on top
        const newest = blocks[blocks.length - 1];
        if (newest?.baseFeePerGas) store.getState().setGasData(gasPrice, 0n, newest.baseFeePerGas);
        httpOk();
      } catch (error) {
        if (cancelled) return;
        console.error('Failed to fetch initial blocks', error);
        dispatch({ type: 'rpc-error' }, messageOf(error));
      } finally {
        loading = false;
      }
    };

    const startWatch = () => {
      unwatch?.();
      const onBlock = (block: Block) => {
        ingest(block, 50);
        if (cancelled) return;
        if (!wsFailed) dispatch({ type: 'rpc-ok', via: 'ws' });
        else dispatch({ type: 'rpc-ok', via: 'http' });
        http
          .getGasPrice()
          .then((price) => {
            if (!cancelled) store.getState().setGasData(price, 0n, block.baseFeePerGas || 0n);
          })
          .catch(() => {});
      };
      if (wsClient && !wsFailed) {
        unwatch = wsClient.watchBlocks({
          includeTransactions: true,
          onBlock: (b) => onBlock(b as unknown as Block),
          onError: (error) => failOverToPolling(error),
        });
        // A quiet chain emits no blocks, so confirm the socket works with a real call.
        wsClient
          .getBlockNumber({ cacheTime: 0 })
          .then(() => {
            if (!wsFailed) dispatch({ type: 'rpc-ok', via: 'ws' });
          })
          .catch((error) => failOverToPolling(error));
      } else {
        unwatch = http.watchBlocks({
          includeTransactions: true,
          pollingInterval: POLL_MS,
          onBlock: (b) => onBlock(b as unknown as Block),
          onError: () => {}, // the poll loop below owns rpc-error reporting
        });
      }
    };

    function failOverToPolling(error: unknown) {
      if (cancelled || wsFailed) return;
      console.warn('WebSocket block stream failed, falling back to HTTP polling.', error);
      wsFailed = true;
      dispatch({ type: 'ws-error' }, messageOf(error));
      startWatch();
    }

    let resetPending = false;

    const resetEverything = () => {
      resetPending = false;
      store.getState().chainReset();
      queryClient.clear();
      clearCapabilities();
      void useArtifactStore.getState().load();
      lastSeen = null;
      void loadInitial();
      startWatch();
    };

    const tick = async () => {
      if (polling) return;
      polling = true;
      try {
        const wasDisconnected = store.getState().status === 'disconnected';
        // Snapshot before asking the node: any block in it was already known to the node, so only a
        // real reset can put `latest` below it. Later WS blocks must not leak into the comparison.
        const seen = lastSeen;
        const latest = await http.getBlockNumber({ cacheTime: 0 });
        if (cancelled) return;
        let hashAtSeen: `0x${string}` | null = null;
        if (seen && latest >= seen.number) {
          try {
            hashAtSeen = (await http.getBlock({ blockNumber: seen.number })).hash;
          } catch (e) {
            if (!(e instanceof BlockNotFoundError)) throw e;
          }
        }
        if (cancelled) return;
        const verdict = nextResetState({ pending: resetPending }, isChainReset(seen, latest, hashAtSeen));
        resetPending = verdict.pending;
        if (verdict.reset) {
          resetEverything();
          return;
        }
        if (resetPending) return; // suspected once: re-check on the next tick before touching anything
        httpOk();
        if (store.getState().blocks.length === 0) void loadInitial();
        else if (wasDisconnected) startWatch(); // the subscription may have died with the node
      } catch (error) {
        resetPending = false;
        if (!cancelled) dispatch({ type: 'rpc-error' }, messageOf(error));
      } finally {
        polling = false;
      }
    };

    void loadInitial();
    startWatch();
    const timer = setInterval(() => void tick(), POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
      unwatch?.();
    };
  }, [activeNetworkId, getActiveNetwork]);
};
