import { useQuery } from '@tanstack/react-query';
import { getHttpClient } from '../lib/client';
import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';

export const useAddressDetails = (address: string | undefined) => {
  const { getActiveNetwork } = useNetworkStore();
  const activeNetwork = getActiveNetwork();
  const epoch = useBlockStore((s) => s.epoch);

  return useQuery({
    queryKey: ['address', activeNetwork.id, epoch, address],
    queryFn: async () => {
      if (!address) throw new Error('Address required');
      const client = getHttpClient(activeNetwork);
      
      const balance = await client.getBalance({ address: address as `0x${string}` });
      const code = await client.getBytecode({ address: address as `0x${string}` });
      const transactionCount = await client.getTransactionCount({ address: address as `0x${string}` });
      
      return {
        address,
        balance,
        code,
        isContract: code && code !== '0x',
        transactionCount
      };
    },
    enabled: !!address,
  });
};
