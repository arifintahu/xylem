import type { Resolution } from '../artifacts/types';

export const UNVERIFIED_NOTE = 'from broadcast, unverified';

export function shortAddress(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

/** The name part alone, or null when the address has no name. */
export function resolvedTitle(r: Resolution | undefined): string | null {
  if (!r || r.kind === 'unresolved') return null;
  if (r.kind === 'proxy') return `${r.name ?? 'Proxy'} → ${r.implementationName}`;
  return r.name;
}

export function displayName(address: string, r: Resolution | undefined): { text: string; note?: string } {
  const title = resolvedTitle(r);
  if (title === null || !r) return { text: address };
  const text = `${title} ${shortAddress(address)}`;
  const unverified = r.kind === 'label-only' || (r.kind === 'proxy' && r.name !== null && !r.nameVerified);
  return unverified ? { text, note: UNVERIFIED_NOTE } : { text };
}
