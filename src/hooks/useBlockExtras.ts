import { useQuery } from '@tanstack/react-query';
import { formatTransactionReceipt, type RpcTransactionReceipt, type TransactionReceipt } from 'viem';
import { getHttpClient } from '../lib/client';
import { sharedLimiter } from '../lib/limit';
import { rawRequest } from '../rpc/raw';
import { classifyRpcError, getCapability, withCapability } from '../rpc/capabilities';
import { countBlockInternalCalls } from '../trace/callTree';
import { useQueryCtx } from './useQueryCtx';

/** Per-transaction fallbacks (receipts, traces) run only for blocks up to this size. */
export const MAX_DETAILED_TXS = 200;
const CONCURRENCY = 8;

interface BlockLike {
  number: bigint;
  transactions: { hash: `0x${string}` }[];
}

export function useBlockReceipts(block: BlockLike | undefined) {
  const { network, epoch } = useQueryCtx();
  return useQuery<{ receipts: TransactionReceipt[] | null; skipped: boolean }>({
    queryKey: ['blockReceipts', network.id, epoch, block?.number.toString()],
    queryFn: async () => {
      const txs = block!.transactions;
      if (txs.length === 0) return { receipts: [], skipped: false };
      if (txs.length > MAX_DETAILED_TXS) return { receipts: null, skipped: true };
      const client = getHttpClient(network);
      const limited = sharedLimiter(network.rpcUrl, CONCURRENCY);
      const receipts = await withCapability<TransactionReceipt[]>(
        network.rpcUrl,
        'blockReceipts',
        async () => {
          const raw = await rawRequest<RpcTransactionReceipt[] | null>(network, 'eth_getBlockReceipts', [
            `0x${block!.number.toString(16)}`,
          ]);
          if (!Array.isArray(raw)) throw new Error('eth_getBlockReceipts returned no receipts');
          if (raw.length !== txs.length) throw new Error('eth_getBlockReceipts returned a different receipt count');
          return raw.map((r) => formatTransactionReceipt(r));
        },
        // All-or-nothing: fee totals need every receipt, so one failure fails the query.
        () => Promise.all(txs.map((t) => limited(() => client.getTransactionReceipt({ hash: t.hash })))),
      );
      return { receipts, skipped: false };
    },
    enabled: !!block,
    staleTime: Infinity,
    retry: (count) => count < 1,
  });
}

export function useBlockInternalCalls(block: BlockLike | undefined) {
  const { network, epoch } = useQueryCtx();
  return useQuery<{ supported: boolean; count: number | null; skipped: boolean }>({
    queryKey: ['blockInternalCalls', network.id, epoch, block?.number.toString()],
    queryFn: async () => {
      const txs = block!.transactions;
      if (txs.length === 0) return { supported: true, count: 0, skipped: false };
      if (txs.length > MAX_DETAILED_TXS) return { supported: true, count: null, skipped: true };
      if (getCapability(network.rpcUrl, 'callTracer') === false) {
        return { supported: false, count: null, skipped: false };
      }

      const viaBlock = await withCapability<number | null>(network.rpcUrl, 'traceBlock', async () => {
        const items = await rawRequest<unknown>(network, 'debug_traceBlockByNumber', [
          `0x${block!.number.toString(16)}`,
          { tracer: 'callTracer' },
        ]);
        return countBlockInternalCalls(items, txs.length);
      });
      // null from withCapability = traceBlock unsupported; a null count = incomplete result (never a partial number).
      if (viaBlock !== null) return { supported: true, count: viaBlock, skipped: false };
      if (getCapability(network.rpcUrl, 'traceBlock') === true) return { supported: true, count: null, skipped: false };

      const limited = sharedLimiter(network.rpcUrl, CONCURRENCY);
      const perTx = await withCapability<{ roots: unknown[] | null }>(network.rpcUrl, 'callTracer', async () => {
        const settled = await Promise.allSettled(
          txs.map((t) =>
            limited(() => rawRequest(network, 'debug_traceTransaction', [t.hash, { tracer: 'callTracer' }])),
          ),
        );
        const unsupported = settled.find((r) => r.status === 'rejected' && classifyRpcError(r.reason) === 'unsupported');
        if (unsupported && unsupported.status === 'rejected') throw unsupported.reason;
        if (settled.some((r) => r.status === 'rejected')) return { roots: null };
        return { roots: settled.map((r) => (r as PromiseFulfilledResult<unknown>).value) };
      });
      if (!perTx) return { supported: false, count: null, skipped: false };
      if (!perTx.roots) return { supported: true, count: null, skipped: false };
      return {
        supported: true,
        count: countBlockInternalCalls(perTx.roots.map((result) => ({ result })), txs.length),
        skipped: false,
      };
    },
    enabled: !!block,
    staleTime: Infinity,
    retry: (count) => count < 1,
  });
}
