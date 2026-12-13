import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blockFees, confirmations, decodeExtraData, gasTargetDelta, txFees } from './fees';

const block = JSON.parse(readFileSync('test/fixtures/rpc/anvil-block5.json', 'utf8'));
const rawReceipts = JSON.parse(readFileSync('test/fixtures/rpc/anvil-block5-receipts.json', 'utf8'));
const receipts = rawReceipts.map((r: { gasUsed: string; effectiveGasPrice: string; status: string }) => ({
  gasUsed: BigInt(r.gasUsed),
  effectiveGasPrice: BigInt(r.effectiveGasPrice),
  status: r.status === '0x1' ? ('success' as const) : ('reverted' as const),
}));

describe('txFees', () => {
  it('splits gas price into base and priority', () => {
    expect(txFees({ gasUsed: 21000n, gasLimit: 30000n, effectiveGasPrice: 770n, baseFeePerGas: 590n })).toEqual({
      fee: 16170000n,
      gasPrice: 770n,
      baseFee: 590n,
      priorityFee: 180n,
      burnt: 12390000n,
      gasUsedPct: 70,
    });
  });
  it('handles legacy blocks without base fee', () => {
    expect(txFees({ gasUsed: 1n, gasLimit: 1n, gasPrice: 5n })).toMatchObject({
      baseFee: null,
      priorityFee: null,
      burnt: null,
      fee: 5n,
    });
  });
  it('never returns a negative priority fee', () => {
    expect(txFees({ gasUsed: 10n, gasLimit: 10n, effectiveGasPrice: 5n, baseFeePerGas: 9n })?.priorityFee).toBe(0n);
  });
  it('gasUsedPct is null when gasLimit is 0', () =>
    expect(txFees({ gasUsed: 1n, gasLimit: 0n, gasPrice: 1n })?.gasUsedPct).toBeNull());
  it('returns null without any price', () => expect(txFees({ gasUsed: 1n, gasLimit: 1n })).toBeNull());
});

describe('blockFees', () => {
  it('block 5: reward = tips, burnt = base x gasUsed, 1 failed', () => {
    const base = BigInt(block.baseFeePerGas);
    const gasUsed = BigInt(block.gasUsed);
    const r = blockFees({ baseFeePerGas: base, gasUsed }, receipts);
    expect(r.reward).toBe((BigInt(rawReceipts[0].effectiveGasPrice) - base) * BigInt(rawReceipts[0].gasUsed));
    expect(r.burnt).toBe(base * gasUsed);
    expect(r.failed).toBe(1);
  });
  it('pre-1559 reward = sum gasPrice x gasUsed, burnt null', () => {
    const r = blockFees({ gasUsed: 3n }, [
      { gasUsed: 2n, effectiveGasPrice: 10n, status: 'success' },
      { gasUsed: 1n, effectiveGasPrice: 4n, status: 'success' },
    ]);
    expect(r).toEqual({ reward: 24n, burnt: null, failed: 0 });
  });
  it('reward is null when a receipt lacks a price', () => {
    const r = blockFees({ gasUsed: 3n, baseFeePerGas: 1n }, [
      { gasUsed: 2n, effectiveGasPrice: 10n, status: 'success' },
      { gasUsed: 1n, status: 'success' },
    ]);
    expect(r.reward).toBeNull();
  });
  it('clamps a price below the base fee to a zero tip', () => {
    const r = blockFees({ gasUsed: 3n, baseFeePerGas: 5n }, [
      { gasUsed: 2n, effectiveGasPrice: 8n, status: 'success' },
      { gasUsed: 1n, effectiveGasPrice: 3n, status: 'success' },
    ]);
    expect(r.reward).toBe(6n);
  });
  it('failed is null without receipts', () =>
    expect(blockFees({ gasUsed: 1n, baseFeePerGas: 1n }, null).failed).toBeNull());
  it('reward is null without receipts', () =>
    expect(blockFees({ gasUsed: 1n, baseFeePerGas: 1n }, null).reward).toBeNull());
});

describe('gasTargetDelta', () => {
  it('is percent vs gasLimit/2', () => expect(gasTargetDelta(30957n, 30000000n)).toBeCloseTo(-99.79, 1));
  it('is null when the target is 0', () => expect(gasTargetDelta(1n, 1n)).toBeNull());
});

describe('decodeExtraData', () => {
  it('anvil text, binary stays hex-only', () => {
    expect(decodeExtraData('0x616e76696c')).toEqual({ text: 'anvil', hex: '0x616e76696c' });
    expect(decodeExtraData('0xd883010d0e').text).toBeNull();
    expect(decodeExtraData('0x').text).toBeNull();
  });
  it('invalid UTF-8, odd length and whitespace-only give no text', () => {
    expect(decodeExtraData('0xff').text).toBeNull();
    expect(decodeExtraData('0x616' as `0x${string}`).text).toBeNull();
    expect(decodeExtraData('0x202020').text).toBeNull();
  });
  it('accepts uppercase hex', () => expect(decodeExtraData('0x616E76696C').text).toBe('anvil'));
  it('rejects control characters', () => expect(decodeExtraData('0x610a62').text).toBeNull());
});

describe('confirmations', () => {
  it('latest - block + 1, null when unknown or negative', () => {
    expect(confirmations(5n, 7n)).toBe(3);
    expect(confirmations(5n, null)).toBeNull();
    expect(confirmations(9n, 7n)).toBeNull();
  });
});
