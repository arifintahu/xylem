export interface SeenBlock {
  number: bigint;
  hash: `0x${string}`;
}

/**
 * Detects a local-chain restart. `hashAtSeenHeight` is the node's current hash at
 * `lastSeen.number`, or null if it has no such block.
 */
export function isChainReset(
  lastSeen: SeenBlock | null,
  latestNumber: bigint,
  hashAtSeenHeight: `0x${string}` | null,
): boolean {
  if (!lastSeen) return false;
  if (latestNumber < lastSeen.number) return true;
  return hashAtSeenHeight !== lastSeen.hash;
}
