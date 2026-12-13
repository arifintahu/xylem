import { envNetwork, parseConfig, type AppConfig } from './network';

async function fetchRuntimeConfig(fetchFn: typeof fetch) {
  try {
    const res = await fetchFn('/config.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
    try {
      const parsed = parseConfig(JSON.parse(await res.text()));
      if (parsed.networks.length > 0) return parsed;
      if (isJson) console.warn('Xylem: /config.json has no valid networks; ignoring it.');
    } catch (e) {
      // A non-JSON body is the SPA index.html fallback and stays silent.
      if (isJson) console.warn('Xylem: /config.json is not valid JSON; ignoring it.', e);
    }
    return null;
  } catch {
    return null; // network error
  }
}

export async function loadAppConfig(
  fetchFn: typeof fetch,
  env: Record<string, string | undefined>,
): Promise<AppConfig> {
  const runtime = await fetchRuntimeConfig(fetchFn);
  if (runtime) return { ...runtime, source: 'runtime' };

  const fromEnv = envNetwork(env);
  if (fromEnv) return { networks: [fromEnv], artifactsUrl: null, source: 'build' };

  return { networks: [], artifactsUrl: null, source: 'none' };
}

let current: AppConfig | null = null;

export function setAppConfig(c: AppConfig): void {
  current = c;
}

export function getAppConfig(): AppConfig {
  if (!current) throw new Error('App config not loaded');
  return current;
}
