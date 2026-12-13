import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Network } from '../config/network';
import { clearCapabilities } from '../rpc/capabilities';

export function pickActiveNetworkId(
  networks: Network[],
  persistedId: string | undefined,
  chainParam: string | null,
): { id: string } | { error: 'unknown-chain'; chainParam: string } {
  if (chainParam !== null) {
    const match = networks.find((n) => n.chainId === Number(chainParam));
    return match ? { id: match.id } : { error: 'unknown-chain', chainParam };
  }
  const persisted = networks.find((n) => n.id === persistedId);
  return { id: (persisted ?? networks[0]).id };
}

interface NetworkState {
  networks: Network[];
  activeNetworkId: string;
  chainError: string | null;
  init: (networks: Network[], chainParam: string | null) => void;
  setActiveNetwork: (id: string) => void;
  getActiveNetwork: () => Network;
}

export const useNetworkStore = create<NetworkState>()(
  persist(
    (set, get) => ({
      networks: [],
      activeNetworkId: '',
      chainError: null,
      init: (networks, chainParam) => {
        const picked = pickActiveNetworkId(networks, get().activeNetworkId || undefined, chainParam);
        if ('error' in picked) {
          // Keep the user's saved choice (if still valid) so a bad link does not overwrite it.
          const kept = networks.find((n) => n.id === get().activeNetworkId) ?? networks[0];
          set({ networks, activeNetworkId: kept.id, chainError: picked.chainParam });
        } else {
          set({ networks, activeNetworkId: picked.id, chainError: null });
        }
      },
      setActiveNetwork: (id) => {
        clearCapabilities();
        set({ activeNetworkId: id, chainError: null });
      },
      getActiveNetwork: () => {
        const { networks, activeNetworkId } = get();
        return networks.find((n) => n.id === activeNetworkId) || networks[0];
      },
    }),
    {
      name: 'network-storage',
      version: 2,
      partialize: (s) => ({ activeNetworkId: s.activeNetworkId }),
      migrate: (persisted) => {
        const id = (persisted as { activeNetworkId?: unknown } | null)?.activeNetworkId;
        return typeof id === 'string' ? { activeNetworkId: id } : {};
      },
    }
  )
);
