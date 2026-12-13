import { describe, it, expect } from 'vitest';
import { isChainReset } from './resetDetector';

const seen = { number: 10n, hash: '0xaa' as const };

describe('isChainReset', () => {
  it('no history, no reset', () => expect(isChainReset(null, 0n, null)).toBe(false));
  it('height went backwards', () => expect(isChainReset(seen, 3n, null)).toBe(true));
  it('same height, different hash (restart then redeploy)', () => expect(isChainReset(seen, 12n, '0xbb')).toBe(true));
  it('block at seen height is gone', () => expect(isChainReset(seen, 10n, null)).toBe(true));
  it('normal progress', () => expect(isChainReset(seen, 12n, '0xaa')).toBe(false));
});
