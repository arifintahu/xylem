import { useQuery } from '@tanstack/react-query';
import { TransactionNotFoundError, TransactionReceiptNotFoundError } from 'viem';
import { getHttpClient } from '../lib/client';
import { toTxView, type TxView } from '../lib/txView';
import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';

export const useTransactionDetails = (hash: string | undefined) => {
  const { getActiveNetwork } = useNetworkStore();
  const activeNetwork = getActiveNetwork();
  const epoch = useBlockStore((s) => s.epoch);

  return useQuery<TxView | null>({
    queryKey: ['transaction', activeNetwork.id, epoch, hash],
    queryFn: async () => {
      if (!hash) throw new Error('Hash required');
      const client = getHttpClient(activeNetwork);
      const h = hash as `0x${string}`;

      let tx;
      try {
        tx = await client.getTransaction({ hash: h });
      } catch (e) {
        if (e instanceof TransactionNotFoundError) return null;
        throw e;
      }

      let receipt = null;
      try {
        receipt = await client.getTransactionReceipt({ hash: h });
      } catch (e) {
        if (!(e instanceof TransactionReceiptNotFoundError)) throw e;
      }

      let timestamp: bigint | null = null;
      if (tx.blockNumber) {
        const block = await client.getBlock({ blockNumber: tx.blockNumber });
        timestamp = block.timestamp;
      }

      return toTxView(tx, receipt, timestamp);
    },
    enabled: !!hash,
    refetchInterval: (query) => (query.state.data?.state === 'pending' ? 2000 : false),
  });
};
