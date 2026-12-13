export type Capability = 'callTracer' | 'prestateDiff' | 'blockReceipts' | 'traceBlock';
export type RpcErrorKind = 'unsupported' | 'transient';

const UNSUPPORTED_CODES = new Set([-32601, -32004]);
const UNSUPPORTED_MESSAGE = /\bmethod\b[^\n]*\bnot (supported|found|available)\b|\bnot supported\b/i;
const MAX_DEPTH = 8;

/** Unsupported = JSON-RPC -32601/-32004, or a "method ... not supported/found/available" / "not supported" message
 *  anywhere in the cause chain. "transaction/block not found" is transient (a stale hash, not a missing method). */
export function classifyRpcError(e: unknown): RpcErrorKind {
  let cur: unknown = e;
  for (let depth = 0; depth < MAX_DEPTH && cur && typeof cur === 'object'; depth++) {
    const o = cur as Record<string, unknown>;
    if (typeof o.code === 'number' && UNSUPPORTED_CODES.has(o.code)) return 'unsupported';
    for (const key of ['message', 'shortMessage', 'details'] as const) {
      const v = o[key];
      if (typeof v === 'string' && UNSUPPORTED_MESSAGE.test(v)) return 'unsupported';
    }
    cur = o.cause;
  }
  return 'transient';
}

const cache = new Map<string, boolean>();
/** Bumped by clearCapabilities; a request started in an older generation must not write its result. */
let generation = 0;
const keyOf = (rpcUrl: string, c: Capability) => `${rpcUrl}|${c}`;

export function getCapability(rpcUrl: string, c: Capability): boolean | undefined {
  return cache.get(keyOf(rpcUrl, c));
}

export function clearCapabilities(): void {
  cache.clear();
  generation++;
}

/** Wrap only method-level calls: a data error (e.g. unknown hash) must not be cached as "unsupported".
 *  Runs `primary`; on an 'unsupported' error caches false and runs `fallback` (or returns null when none).
 *  Success caches true. A cached false skips `primary`. Transient errors propagate and cache nothing.
 *  Results of a request that started before the last clearCapabilities() are not cached. */
export async function withCapability<T>(
  rpcUrl: string,
  c: Capability,
  primary: () => Promise<T>,
  fallback?: () => Promise<T>,
): Promise<T | null> {
  const key = keyOf(rpcUrl, c);
  const started = generation;
  const record = (v: boolean) => {
    if (generation === started) cache.set(key, v);
  };
  if (cache.get(key) !== false) {
    try {
      const result = await primary();
      record(true);
      return result;
    } catch (e) {
      if (classifyRpcError(e) !== 'unsupported') throw e;
      record(false);
    }
  }
  return fallback ? fallback() : null;
}
