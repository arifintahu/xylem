export interface Network {
  id: string;
  chainId: number;
  name: string;
  rpcUrl: string;
  wsUrl: string; // '' when none
  currency: {
    name: string;
    symbol: string;
    decimals: number;
  };
  blockExplorerBaseUrl?: string;
}

export interface AppConfig {
  networks: Network[];
  artifactsUrl: string | null;
  source: 'runtime' | 'build' | 'none';
}

type Env = Record<string, string | undefined>;

const slug = (name: string): string => name.toLowerCase().replace(/\s+/g, '-');

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v !== '' ? v : undefined;

const toNetwork = (raw: unknown): Network | null => {
  if (!isRecord(raw)) return null;
  const chainId = Number(raw.id);
  const name = str(raw.name);
  const rpcUrl = str(raw.rpcUrl);
  if (raw.id === undefined || raw.id === null || raw.id === '' || !Number.isFinite(chainId) || !name || !rpcUrl) {
    return null;
  }
  const cur = isRecord(raw.currency) ? raw.currency : {};
  return {
    id: slug(name),
    chainId,
    name,
    rpcUrl,
    wsUrl: str(raw.wsUrl) ?? '',
    currency: {
      name: str(cur.name) ?? 'Ether',
      symbol: str(cur.symbol) ?? 'ETH',
      decimals: Number.isFinite(Number(cur.decimals)) && cur.decimals !== undefined ? Number(cur.decimals) : 18,
    },
    blockExplorerBaseUrl: str(raw.blockExplorerBaseUrl),
  };
};

export function parseConfig(json: unknown): { networks: Network[]; artifactsUrl: string | null } {
  if (!isRecord(json)) return { networks: [], artifactsUrl: null };
  const list = Array.isArray(json.networks) ? json.networks : [];
  const networks = list.map(toNetwork).filter((n): n is Network => n !== null);
  const artifactsUrl = isRecord(json.artifacts) ? str(json.artifacts.url) ?? null : null;
  return { networks, artifactsUrl };
}

export function envNetwork(env: Env): Network | null {
  const chainId = Number(env.VITE_CHAIN_ID);
  const rpcUrl = env.VITE_CHAIN_RPC_URL;
  if (!env.VITE_CHAIN_ID || !Number.isFinite(chainId) || !rpcUrl) return null;
  const name = env.VITE_CHAIN_NAME || `Chain ${chainId}`;
  return {
    id: slug(name),
    chainId,
    name,
    rpcUrl,
    wsUrl: env.VITE_CHAIN_WS_URL || '',
    currency: {
      decimals: Number(env.VITE_CHAIN_CURRENCY_DECIMALS || '18'),
      name: env.VITE_CHAIN_CURRENCY_NAME || 'Ether',
      symbol: env.VITE_CHAIN_CURRENCY_SYMBOL || 'ETH',
    },
    blockExplorerBaseUrl: env.VITE_CHAIN_BLOCK_EXPLORER_BASE_URL || undefined,
  };
}
