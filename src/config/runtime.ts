import { envNetwork, parseConfig, type AppConfig } from './network';

async function fetchRuntimeConfig(fetchFn: typeof fetch) {
  try {
    const res = await fetchFn('/config.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const parsed = parseConfig(JSON.parse(await res.text()));
    return parsed.networks.length > 0 ? parsed : null;
  } catch {
    return null; // network error or non-JSON body (e.g. SPA index.html fallback)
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
