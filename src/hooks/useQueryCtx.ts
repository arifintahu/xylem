import { useNetworkStore } from '../store/networkStore';
import { useBlockStore } from '../store/blockStore';

/** Active network and epoch: the shared part of every query key. */
export function useQueryCtx() {
  const network = useNetworkStore((s) => s.getActiveNetwork)();
  const epoch = useBlockStore((s) => s.epoch);
  return { network, epoch };
}
