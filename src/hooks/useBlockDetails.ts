import { useQuery } from '@tanstack/react-query';
import { getHttpClient } from '../lib/client';
import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';

export const useBlockDetails = (blockNumberOrHash: string | undefined) => {
  const { getActiveNetwork } = useNetworkStore();
  const activeNetwork = getActiveNetwork();
  const epoch = useBlockStore((s) => s.epoch);

  return useQuery({
    queryKey: ['block', activeNetwork.id, epoch, blockNumberOrHash],
    queryFn: async () => {
      if (!blockNumberOrHash) throw new Error('Block number or hash required');
      
      const client = getHttpClient(activeNetwork);
      
      const isHash = blockNumberOrHash.length === 66;
      
      if (isHash) {
        return await client.getBlock({
          blockHash: blockNumberOrHash as `0x${string}`,
          includeTransactions: true 
        });
      } else {
        return await client.getBlock({
          blockNumber: BigInt(blockNumberOrHash),
          includeTransactions: true 
        });
      }
    },
    enabled: !!blockNumberOrHash,
  });
};
