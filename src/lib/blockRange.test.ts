import { describe, it, expect } from 'vitest';
import { initialBlockNumbers } from './blockRange';

describe('initialBlockNumbers', () => {
  it('returns the last 10 blocks ascending', () => {
    expect(initialBlockNumbers(124n)).toEqual([115n,116n,117n,118n,119n,120n,121n,122n,123n,124n]);
  });
  it('never goes below zero on a short chain', () => {
    expect(initialBlockNumbers(3n)).toEqual([0n, 1n, 2n, 3n]);
  });
  it('returns only genesis on a fresh chain', () => {
    expect(initialBlockNumbers(0n)).toEqual([0n]);
  });
});
