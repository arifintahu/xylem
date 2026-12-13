export interface SeenBlock {
  number: bigint;
  hash: `0x${string}`;
}

export interface ResetState {
  pending: boolean;
}

/**
 * A single poll can disagree with the stream because hosted RPCs load-balance across backends
 * that lag by a block, or because the head reorged. Only a suspicion that holds on two
 * consecutive polls (each with a fresh snapshot) counts as a reset.
 */
export function nextResetState(prev: ResetState, suspected: boolean): ResetState & { reset: boolean } {
  if (!suspected) return { pending: false, reset: false };
  if (prev.pending) return { pending: false, reset: true };
  return { pending: true, reset: false };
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
