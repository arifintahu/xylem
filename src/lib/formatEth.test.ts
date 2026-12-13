import { describe, expect, it } from 'vitest';
import { formatEth } from './formatEth';

describe('formatEth', () => {
  it('formats zero', () => expect(formatEth(0n)).toBe('0'));
  it('keeps full precision for 1 wei', () => expect(formatEth(1n)).toBe('0.000000000000000001'));
  it('trims whole ETH', () => expect(formatEth(1000000000000000000n)).toBe('1'));
  it('trims trailing zeros', () => expect(formatEth(24300000000000n)).toBe('0.0000243'));
  it('keeps integer and fraction', () => expect(formatEth(1500000000000000000n)).toBe('1.5'));
  it('formats negative values', () => {
    expect(formatEth(-1n)).toBe('-0.000000000000000001');
    expect(formatEth(-1500000000000000000n)).toBe('-1.5');
  });
});
