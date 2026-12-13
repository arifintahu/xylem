import { create } from 'zustand';
import { useQuery } from '@tanstack/react-query';
import { crawlArtifacts, type CrawlCache } from '../artifacts/crawl';
import { buildRegistry } from '../artifacts/registry';
import { resolveAddress } from '../artifacts/resolve';
import type { Registry, Resolution } from '../artifacts/types';
import { getAppConfig } from '../config/runtime';
import { getHttpClient } from '../lib/client';
import { useNetworkStore } from './networkStore';
import { useBlockStore } from './blockStore';

interface ArtifactState {
  status: 'idle' | 'loading' | 'ready' | 'unavailable';
  registry: Registry | null;
  filesRead: number;
  filesSkipped: number;
  /** Bumped whenever the registry is replaced; part of the resolution query key, so old resolutions are never reused. */
  generation: number;
  load: () => Promise<void>;
}

type CrawlStorage = { getItem(k: string): string | null; setItem(k: string, v: string): void };

/** sessionStorage, tolerating a missing or full store. */
function sessionCache(): CrawlCache | undefined {
  try {
    const s = (globalThis as { sessionStorage?: CrawlStorage }).sessionStorage;
    if (!s) return undefined;
    return {
      get: (k) => {
        try {
          return s.getItem(k);
        } catch {
          return null;
        }
      },
      set: (k, v) => {
        try {
          s.setItem(k, v);
        } catch {
          // quota or privacy mode: crawl just runs uncached
        }
      },
    };
  } catch {
    return undefined;
  }
}

let loadToken = 0;

export const useArtifactStore = create<ArtifactState>((set, get) => ({
  status: 'idle',
  registry: null,
  filesRead: 0,
  filesSkipped: 0,
  generation: 0,
  load: async () => {
    const token = ++loadToken;
    const { artifactsUrl } = getAppConfig();
    if (!artifactsUrl) {
      set({ status: 'unavailable', registry: null, filesRead: 0, filesSkipped: 0, generation: get().generation + 1 });
      return;
    }
    // Drop the old registry now: names must come only from the new crawl, never from the previous chain or run.
    set({ status: 'loading', registry: null, filesRead: 0, filesSkipped: 0, generation: get().generation + 1 });
    try {
      const chainId = useNetworkStore.getState().getActiveNetwork().chainId;
      const result = await crawlArtifacts(artifactsUrl, chainId, fetch.bind(globalThis), sessionCache());
      if (token !== loadToken) return;
      set({
        status: result.available ? 'ready' : 'unavailable',
        registry: result.available ? buildRegistry(result.contracts, result.labels) : null,
        filesRead: result.filesRead,
        filesSkipped: result.filesSkipped,
        generation: get().generation + 1,
      });
    } catch (e) {
      if (token !== loadToken) return;
      console.error('Failed to load artifacts', e);
      set({ status: 'unavailable', registry: null, filesRead: 0, filesSkipped: 0, generation: get().generation + 1 });
    }
  },
}));

// Labels belong to one chain id: reload when the user switches network. Changes before the first load()
// (startup init) are ignored; main.tsx starts that load.
useNetworkStore.subscribe((state, prev) => {
  if (loadToken > 0 && state.activeNetworkId !== prev.activeNetworkId) void useArtifactStore.getState().load();
});

export function useResolution(address: `0x${string}` | null | undefined): Resolution | undefined {
  const registry = useArtifactStore((s) => s.registry);
  const generation = useArtifactStore((s) => s.generation);
  const networkId = useNetworkStore((s) => s.activeNetworkId);
  const epoch = useBlockStore((s) => s.epoch);

  const { data } = useQuery<Resolution>({
    queryKey: ['resolution', networkId, epoch, generation, address?.toLowerCase()],
    queryFn: () => {
      const client = getHttpClient(useNetworkStore.getState().getActiveNetwork());
      return resolveAddress(address as `0x${string}`, registry as Registry, {
        getCode: async (a) => (await client.getCode({ address: a })) ?? '0x',
        getStorageAt: async (a, slot) => (await client.getStorageAt({ address: a, slot })) ?? '0x',
      });
    },
    enabled: !!address && !!registry,
    staleTime: Infinity,
    retry: 1,
  });
  return data;
}
