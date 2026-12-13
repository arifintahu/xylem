import { describe, it, expect } from 'vitest';
import type { Transaction, TransactionReceipt } from 'viem';
import { toTxView } from './txView';

const A = '0x1111111111111111111111111111111111111111' as const;
const B = '0x2222222222222222222222222222222222222222' as const;
const C = '0xc0dec0dec0dec0dec0dec0dec0dec0dec0dec0de' as const;
const H = `0x${'ab'.repeat(32)}` as const;

const tx = {
  hash: H, from: A, to: B, blockNumber: 5n, value: 10n, nonce: 3, gas: 21000n, input: '0x',
} as unknown as Transaction;

const okReceipt = {
  status: 'success', gasUsed: 21000n, effectiveGasPrice: 7n, contractAddress: null, logs: [],
} as unknown as TransactionReceipt;

describe('toTxView', () => {
  it('mined success', () =>
    expect(toTxView(tx, okReceipt, 1700000000n)).toMatchObject({
      state: 'success', gasUsed: 21000n, createdContract: null, gasLimit: 21000n, timestamp: 1700000000n, blockNumber: 5n,
    }));
  it('reverted', () =>
    expect(toTxView(tx, { ...okReceipt, status: 'reverted' }, 1n).state).toBe('reverted'));
  it('contract creation', () =>
    expect(toTxView({ ...tx, to: null } as unknown as Transaction, { ...okReceipt, status: 'reverted', contractAddress: C } as TransactionReceipt, 1n))
      .toMatchObject({ to: null, createdContract: C, state: 'reverted' }));
  it('createdContract ignored when to is set', () =>
    expect(toTxView(tx, { ...okReceipt, contractAddress: C } as TransactionReceipt, 1n).createdContract).toBeNull());
  it('pending has no receipt fields', () =>
    expect(toTxView({ ...tx, blockNumber: null } as unknown as Transaction, null, null)).toMatchObject({
      state: 'pending', gasUsed: null, effectiveGasPrice: null, blockNumber: null, timestamp: null, logs: [],
    }));
});
