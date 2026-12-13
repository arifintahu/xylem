import { describe, it, expect } from 'vitest';
import { isChainReset, nextResetState } from './resetDetector';

const seen = { number: 10n, hash: '0xaa' as const };

describe('isChainReset', () => {
  it('no history, no reset', () => expect(isChainReset(null, 0n, null)).toBe(false));
  it('height went backwards', () => expect(isChainReset(seen, 3n, null)).toBe(true));
  it('same height, different hash (restart then redeploy)', () => expect(isChainReset(seen, 12n, '0xbb')).toBe(true));
  it('block at seen height is gone', () => expect(isChainReset(seen, 10n, null)).toBe(true));
  it('normal progress', () => expect(isChainReset(seen, 12n, '0xaa')).toBe(false));
});

describe('nextResetState', () => {
  const idle = { pending: false };
  it('first suspicion only arms', () => expect(nextResetState(idle, true)).toEqual({ pending: true, reset: false }));
  it('second consecutive suspicion resets and disarms', () =>
    expect(nextResetState({ pending: true }, true)).toEqual({ pending: false, reset: true }));
  it('a clean tick clears the suspicion', () =>
    expect(nextResetState({ pending: true }, false)).toEqual({ pending: false, reset: false }));
  it('a lagging backend then a clean tick never resets', () => {
    const a = nextResetState(idle, true);
    const b = nextResetState({ pending: a.pending }, false);
    const c = nextResetState({ pending: b.pending }, true);
    expect([a.reset, b.reset, c.reset]).toEqual([false, false, false]);
  });
});
