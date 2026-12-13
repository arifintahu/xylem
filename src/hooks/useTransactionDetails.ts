import { useQuery } from '@tanstack/react-query';
import { getHttpClient } from '../lib/client';
import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';

export const useTransactionDetails = (hash: string | undefined) => {
  const { getActiveNetwork } = useNetworkStore();
  const activeNetwork = getActiveNetwork();
  const epoch = useBlockStore((s) => s.epoch);

  return useQuery({
    queryKey: ['transaction', activeNetwork.id, epoch, hash],
    queryFn: async () => {
      if (!hash) throw new Error('Hash required');
      const client = getHttpClient(activeNetwork);
      
      const txPromise = client.getTransaction({ hash: hash as `0x${string}` });
      const receiptPromise = client.getTransactionReceipt({ hash: hash as `0x${string}` });
      
      const [tx, receipt] = await Promise.all([txPromise, receiptPromise]);

      let timestamp = null;
      if (tx.blockNumber) {
        const block = await client.getBlock({ blockNumber: tx.blockNumber });
        timestamp = block.timestamp;
      }
      
      return { ...tx, ...receipt, timestamp }; // Merge tx and receipt
    },
    enabled: !!hash,
  });
};
