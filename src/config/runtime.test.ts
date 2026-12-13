import { describe, it, expect, vi, afterEach } from 'vitest';
import { loadAppConfig } from './runtime';

const ok = (body: string, type = 'application/json') => async () => new Response(body, { status: 200, headers: { 'content-type': type } });
const env = { VITE_CHAIN_ID: '1', VITE_CHAIN_NAME: 'Env', VITE_CHAIN_RPC_URL: 'http://env' };
const file = JSON.stringify({ networks: [{ id: 31337, name: 'Local', rpcUrl: 'http://l' }] });

afterEach(() => vi.restoreAllMocks());

describe('loadAppConfig', () => {
  it('uses the runtime file and ignores env', async () => {
    const c = await loadAppConfig(ok(file) as typeof fetch, env);
    expect(c.source).toBe('runtime'); expect(c.networks.map(n => n.chainId)).toEqual([31337]);
  });
  it('falls back to env when the body is the SPA index.html', async () => {
    const c = await loadAppConfig(ok('<!doctype html><html></html>', 'text/html') as typeof fetch, env);
    expect(c.source).toBe('build'); expect(c.networks[0].name).toBe('Env');
  });
  it('falls back to env on 404 and on network error', async () => {
    expect((await loadAppConfig((async () => new Response('', { status: 404 })) as typeof fetch, env)).source).toBe('build');
    expect((await loadAppConfig((async () => { throw new Error('down'); }) as typeof fetch, env)).source).toBe('build');
  });
  it('falls back when the file has no valid networks', async () => {
    expect((await loadAppConfig(ok('{"networks":[]}') as typeof fetch, env)).source).toBe('build');
  });
  it('reports none when nothing is configured', async () => {
    expect(await loadAppConfig(ok('nope', 'text/html') as typeof fetch, {})).toEqual({ networks: [], artifactsUrl: null, source: 'none' });
  });
  it('warns when a JSON config fails to parse', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await loadAppConfig(ok('{ not json') as typeof fetch, env)).source).toBe('build');
    expect(warn).toHaveBeenCalledOnce();
  });
  it('warns when a JSON config has no valid networks', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await loadAppConfig(ok('{"networks":[]}') as typeof fetch, env)).source).toBe('build');
    expect(warn).toHaveBeenCalledOnce();
  });
  it('stays silent for the SPA html fallback, 404 and a valid file', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await loadAppConfig(ok('<!doctype html>', 'text/html') as typeof fetch, env);
    await loadAppConfig((async () => new Response('', { status: 404 })) as typeof fetch, env);
    await loadAppConfig(ok(file) as typeof fetch, env);
    expect(warn).not.toHaveBeenCalled();
  });
});
