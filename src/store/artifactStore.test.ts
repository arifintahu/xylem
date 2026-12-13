import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrawlResult } from '../artifacts/crawl';

const crawl = vi.hoisted(() => vi.fn());
const config = vi.hoisted(() => ({ artifactsUrl: '/artifacts/' as string | null }));
vi.mock('../artifacts/crawl', () => ({ crawlArtifacts: crawl }));
vi.mock('../config/runtime', () => ({ getAppConfig: () => ({ networks: [], artifactsUrl: config.artifactsUrl, source: 'runtime' }) }));

import { useArtifactStore } from './artifactStore';
import { useNetworkStore } from './networkStore';

const net = (id: string, chainId: number) => ({
  id, chainId, name: id, rpcUrl: 'http://x', wsUrl: '', currency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
});
const result = (name: string): CrawlResult => ({
  contracts: [{ name, sourcePath: `${name}.json`, abi: [], deployedBytecode: '0x00', immutables: [] }],
  labels: [{ address: '0xaa', name }],
  filesRead: 1, filesSkipped: 0, available: true,
});
const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};

beforeEach(() => {
  crawl.mockReset();
  config.artifactsUrl = '/artifacts/';
  useNetworkStore.setState({ networks: [net('a', 1), net('b', 2)], activeNetworkId: 'a' });
  useArtifactStore.setState({ status: 'idle', registry: null, filesRead: 0, filesSkipped: 0 });
});

describe('artifact store load()', () => {
  it('null artifactsUrl is unavailable without crawling', async () => {
    config.artifactsUrl = null;
    await useArtifactStore.getState().load();
    expect(useArtifactStore.getState().status).toBe('unavailable');
    expect(crawl).not.toHaveBeenCalled();
  });

  it('clears the registry when a load starts', async () => {
    crawl.mockResolvedValueOnce(result('Vault'));
    await useArtifactStore.getState().load();
    expect(useArtifactStore.getState().registry?.labels.get('0xaa')).toBe('Vault');
    const d = deferred<CrawlResult>();
    crawl.mockReturnValueOnce(d.promise);
    const p = useArtifactStore.getState().load();
    expect(useArtifactStore.getState().registry).toBeNull();
    expect(useArtifactStore.getState().status).toBe('loading');
    d.resolve(result('Other'));
    await p;
    expect(useArtifactStore.getState().registry?.labels.get('0xaa')).toBe('Other');
  });

  it('a stale load finishing late does not overwrite the newer one', async () => {
    const slow = deferred<CrawlResult>();
    crawl.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(result('New'));
    const first = useArtifactStore.getState().load();
    await useArtifactStore.getState().load();
    slow.resolve(result('Old'));
    await first;
    expect(useArtifactStore.getState().registry?.labels.get('0xaa')).toBe('New');
  });

  it('reloads with the new chain id when the active network changes', async () => {
    crawl.mockResolvedValue(result('Vault'));
    await useArtifactStore.getState().load();
    expect(crawl.mock.calls[0][1]).toBe(1);
    useNetworkStore.setState({ activeNetworkId: 'b' });
    expect(crawl).toHaveBeenCalledTimes(2);
    expect(crawl.mock.calls[1][1]).toBe(2);
  });
});
