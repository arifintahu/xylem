import { useQuery } from '@tanstack/react-query';
import { formatTransactionReceipt, type RpcTransactionReceipt, type TransactionReceipt } from 'viem';
import { getHttpClient } from '../lib/client';
import { createLimiter } from '../lib/limit';
import { rawRequest } from '../rpc/raw';
import { getCapability, withCapability } from '../rpc/capabilities';
import { countInternalCalls, normalizeCallTree } from '../trace/callTree';
import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';

const MAX_TXS = 200;
const CONCURRENCY = 8;

interface BlockLike {
  number: bigint;
  transactions: { hash: `0x${string}` }[];
}

function useCtx() {
  const network = useNetworkStore((s) => s.getActiveNetwork)();
  const epoch = useBlockStore((s) => s.epoch);
  return { network, epoch };
}

export function useBlockReceipts(block: BlockLike | undefined) {
  const { network, epoch } = useCtx();
  return useQuery<{ receipts: TransactionReceipt[] | null; skipped: boolean }>({
    queryKey: ['blockReceipts', network.id, epoch, block?.number.toString()],
    queryFn: async () => {
      const txs = block!.transactions;
      if (txs.length === 0) return { receipts: [], skipped: false };
      if (txs.length > MAX_TXS) return { receipts: null, skipped: true };
      const client = getHttpClient(network);
      const limited = createLimiter(CONCURRENCY);
      const receipts = await withCapability<TransactionReceipt[]>(
        network.rpcUrl,
        'blockReceipts',
        async () => {
          const raw = await rawRequest<RpcTransactionReceipt[] | null>(network, 'eth_getBlockReceipts', [
            `0x${block!.number.toString(16)}`,
          ]);
          if (!Array.isArray(raw)) throw new Error('eth_getBlockReceipts returned no receipts');
          return raw.map((r) => formatTransactionReceipt(r));
        },
        () => Promise.all(txs.map((t) => limited(() => client.getTransactionReceipt({ hash: t.hash })))),
      );
      return { receipts, skipped: false };
    },
    enabled: !!block,
    staleTime: Infinity,
    retry: (count) => count < 1,
  });
}

/** Per-tx `debug_traceTransaction` roots; null when the node lacks call tracing. */
async function traceEach(network: ReturnType<typeof useCtx>['network'], hashes: `0x${string}`[]) {
  const limited = createLimiter(CONCURRENCY);
  const roots = await withCapability(network.rpcUrl, 'callTracer', () =>
    Promise.all(
      hashes.map((h) =>
        limited(() => rawRequest(network, 'debug_traceTransaction', [h, { tracer: 'callTracer' }])),
      ),
    ),
  );
  return roots;
}

export function useBlockInternalCalls(block: BlockLike | undefined) {
  const { network, epoch } = useCtx();
  return useQuery<{ supported: boolean; count: number | null; skipped: boolean }>({
    queryKey: ['blockInternalCalls', network.id, epoch, block?.number.toString()],
    queryFn: async () => {
      const txs = block!.transactions;
      if (txs.length === 0) return { supported: true, count: 0, skipped: false };
      if (txs.length > MAX_TXS) return { supported: true, count: null, skipped: true };
      if (getCapability(network.rpcUrl, 'callTracer') === false) {
        return { supported: false, count: null, skipped: false };
      }
      const sum = (raws: unknown[]) =>
        raws.reduce<number>((n, raw) => {
          const root = normalizeCallTree(raw);
          return n + (root ? countInternalCalls(root) : 0);
        }, 0);

      const hashes = txs.map((t) => t.hash);
      const viaBlock = await withCapability<unknown[]>(network.rpcUrl, 'traceBlock', async () => {
        const items = await rawRequest<Array<{ result?: unknown }> | null>(
          network,
          'debug_traceBlockByNumber',
          [`0x${block!.number.toString(16)}`, { tracer: 'callTracer' }],
        );
        if (!Array.isArray(items)) throw new Error('debug_traceBlockByNumber returned no traces');
        return items.map((i) => i?.result);
      });
      if (viaBlock) return { supported: true, count: sum(viaBlock), skipped: false };

      const roots = await traceEach(network, hashes);
      if (!roots) return { supported: false, count: null, skipped: false };
      return { supported: true, count: sum(roots), skipped: false };
    },
    enabled: !!block,
    staleTime: Infinity,
    retry: (count) => count < 1,
  });
}
