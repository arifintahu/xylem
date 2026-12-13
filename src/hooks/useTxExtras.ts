import { useQuery } from '@tanstack/react-query';
import { getHttpClient } from '../lib/client';
import { rawRequest } from '../rpc/raw';
import { withCapability } from '../rpc/capabilities';
import { normalizeCallTree, type CallFrame } from '../trace/callTree';
import { normalizeStateDiff, type AccountChange } from '../trace/stateDiff';
import type { TxView } from '../lib/txView';
import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';

const retryOnce = (count: number) => count < 1;

function useCtx() {
  const network = useNetworkStore((s) => s.getActiveNetwork)();
  const epoch = useBlockStore((s) => s.epoch);
  return { network, epoch };
}

/** Mined transactions only: pending ones have no trace. */
export function useCallTree(hash?: string, mined = true) {
  const { network, epoch } = useCtx();
  return useQuery<{ supported: boolean; root: CallFrame | null }>({
    queryKey: ['callTree', network.id, epoch, hash],
    queryFn: async () => {
      const raw = await withCapability(network.rpcUrl, 'callTracer', () =>
        rawRequest(network, 'debug_traceTransaction', [hash, { tracer: 'callTracer' }]),
      );
      if (raw === null) return { supported: false, root: null };
      return { supported: true, root: normalizeCallTree(raw) };
    },
    enabled: !!hash && mined,
    staleTime: Infinity,
    retry: retryOnce,
  });
}

export function useStateDiff(hash?: string, feeRecipient?: string, mined = true) {
  const { network, epoch } = useCtx();
  return useQuery<{ supported: boolean; changes: AccountChange[] }>({
    queryKey: ['stateDiff', network.id, epoch, hash, feeRecipient],
    queryFn: async () => {
      const raw = await withCapability(network.rpcUrl, 'prestateDiff', () =>
        rawRequest(network, 'debug_traceTransaction', [
          hash,
          { tracer: 'prestateTracer', tracerConfig: { diffMode: true } },
        ]),
      );
      if (raw === null) return { supported: false, changes: [] };
      return { supported: true, changes: normalizeStateDiff(raw, feeRecipient) };
    },
    enabled: !!hash && mined,
    staleTime: Infinity,
    retry: retryOnce,
  });
}

export function useRawTx(hash?: string) {
  const { network, epoch } = useCtx();
  return useQuery<{ tx: unknown; receipt: unknown }>({
    queryKey: ['rawTx', network.id, epoch, hash],
    queryFn: async () => {
      const [tx, receipt] = await Promise.all([
        rawRequest(network, 'eth_getTransactionByHash', [hash]),
        rawRequest(network, 'eth_getTransactionReceipt', [hash]),
      ]);
      return { tx, receipt };
    },
    enabled: !!hash,
    staleTime: Infinity,
    retry: retryOnce,
  });
}

const HEX_DATA = /^0x([0-9a-fA-F]{2})*$/;

/** Walks the viem error chain for a `data` hex string (the node's revert payload). */
function findRevertData(e: unknown): `0x${string}` | null {
  let cur: unknown = e;
  for (let depth = 0; depth < 10 && cur && typeof cur === 'object'; depth++) {
    const o = cur as Record<string, unknown>;
    if (typeof o.data === 'string' && HEX_DATA.test(o.data) && o.data !== '0x') return o.data as `0x${string}`;
    cur = o.cause;
  }
  return null;
}

/** Replays a reverted tx with eth_call at the previous block to recover revert data when no tracer is available. */
export function useRevertReplay(view: TxView | null | undefined, enabled: boolean) {
  const { network, epoch } = useCtx();
  return useQuery<`0x${string}` | null>({
    queryKey: ['revertReplay', network.id, epoch, view?.hash],
    queryFn: async () => {
      if (!view || view.blockNumber === null) return null;
      const client = getHttpClient(network);
      try {
        await client.call({
          account: view.from,
          to: view.to ?? undefined,
          data: view.input,
          value: view.value,
          gas: view.gasLimit,
          blockNumber: view.blockNumber - 1n,
        });
        return null;
      } catch (e) {
        return findRevertData(e);
      }
    },
    enabled: enabled && !!view && view.state === 'reverted' && view.blockNumber !== null && view.blockNumber > 0n,
    staleTime: Infinity,
    retry: retryOnce,
  });
}
