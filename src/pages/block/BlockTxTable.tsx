import type { TransactionReceipt } from 'viem';
import type { Registry } from '../../artifacts/types';
import { MAX_DETAILED_TXS } from '../../hooks/useBlockExtras';
import { BlockTxRow, type BlockTx } from './BlockTxRow';

export const LARGE_BLOCK_NOTE = 'Per-transaction details skipped for large blocks';

interface BlockTxTableProps {
  transactions: BlockTx[];
  /** Null while loading, on error, or when skipped. */
  receipts: TransactionReceipt[] | null;
  registry: Registry | null;
  symbol: string;
}

export const BlockTxTable = ({ transactions, receipts, registry, symbol }: BlockTxTableProps) => {
  const large = transactions.length > MAX_DETAILED_TXS;
  const byHash = new Map(receipts?.map((r) => [r.transactionHash.toLowerCase(), r]));

  return (
    <section
      aria-labelledby="block-txs-heading"
      className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden"
    >
      <div className="p-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50">
        <h2 id="block-txs-heading" className="text-lg font-bold text-gray-800 dark:text-gray-100">
          Transactions
        </h2>
        {large && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{LARGE_BLOCK_NOTE}</p>}
      </div>
      {transactions.length === 0 ? (
        <p className="p-4 text-sm text-gray-500 dark:text-gray-400">No transactions in this block.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 dark:text-gray-400 uppercase bg-gray-50 dark:bg-gray-800 border-b border-gray-100 dark:border-gray-800">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Hash</th>
                <th scope="col" className="px-4 py-3 font-medium">Method</th>
                <th scope="col" className="px-4 py-3 font-medium">From {'\u2192'} To</th>
                <th scope="col" className="px-4 py-3 font-medium text-right">Value</th>
                <th scope="col" className="px-4 py-3 font-medium text-right">Fee</th>
                <th scope="col" className="px-4 py-3 font-medium text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {transactions.map((tx) => (
                <BlockTxRow
                  key={tx.hash}
                  tx={tx}
                  receipt={byHash.get(tx.hash.toLowerCase())}
                  resolve={!large}
                  registry={registry}
                  symbol={symbol}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
