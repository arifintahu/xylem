import type { Registry } from '../artifacts/types';

/** Address of a deployment of the contract named `query` (case-insensitive); the first when several. */
export function findAddressByName(query: string, registry: Registry | null): string | null {
  if (!registry) return null;
  const q = query.toLowerCase();
  const names = new Set([...registry.byName.keys()].filter((n) => n.toLowerCase() === q));
  if (names.size === 0) return null;
  for (const [address, name] of registry.labels) {
    if (names.has(name)) return address;
  }
  return null;
}
