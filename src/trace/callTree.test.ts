import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  countBlockInternalCalls,
  countInternalCalls,
  findRevertFrame,
  internalTransfers,
  normalizeCallTree,
} from './callTree';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../test/fixtures/rpc/${name}`, import.meta.url)), 'utf8'));

const anvilBorrow = fixture('anvil-borrow-calltracer.json');
const hardhatBorrow = fixture('hardhat-borrow-calltracer.json');
const anvilDeposit = fixture('anvil-deposit-calltracer.json');

const A = '0x00000000000000000000000000000000000000aa';
const frame = (type: string, value: string, extra: Record<string, unknown> = {}) => ({
  from: A,
  to: A,
  type,
  value,
  gas: '0x1',
  gasUsed: '0x1',
  ...extra,
});

describe('normalizeCallTree', () => {
  it('normalises the Anvil borrow tree', () => {
    const t = normalizeCallTree(anvilBorrow)!;
    expect(t).toMatchObject({ type: 'CALL', failed: true, rolledBack: true, depth: 0, gasUsed: 0x78edn });
    expect(t.calls[0]).toMatchObject({ id: '0.0', type: 'STATICCALL', failed: false, rolledBack: true, depth: 1 });
  });

  it('gives the same shape for the Hardhat borrow tree', () => {
    const a = normalizeCallTree(anvilBorrow)!;
    const h = normalizeCallTree(hardhatBorrow)!;
    const pick = (f: typeof a) => ({ from: f.from, to: f.to, type: f.type, failed: f.failed, rolledBack: f.rolledBack });
    expect(pick(h)).toEqual(pick(a));
    expect(h.calls.map(pick)).toEqual(a.calls.map(pick));
  });

  it('handles a successful tree', () => {
    const t = normalizeCallTree(anvilDeposit)!;
    expect(t).toMatchObject({ failed: false, rolledBack: false, id: '0' });
  });

  it('tolerates missing fields and odd casing', () => {
    const t = normalizeCallTree({ from: '0x01', type: 'create', gas: '0x1', gasUsed: '0x5' })!;
    expect(t).toMatchObject({ type: 'CREATE', to: null, value: 0n, output: '0x', input: '0x', calls: [] });
  });

  it('lowercases addresses and parses numbers or garbage quantities', () => {
    const t = normalizeCallTree({ from: '0xABCD', to: '0xEF', gas: 7, gasUsed: 'zz', value: '0x10' })!;
    expect(t).toMatchObject({ from: '0xabcd', to: '0xef', gas: 7n, gasUsed: 0n, value: 16n });
  });

  it('returns null for garbage', () => {
    for (const x of [null, 1, 'x', {}, [], undefined]) expect(normalizeCallTree(x)).toBeNull();
  });

  it('assigns dotted path ids', () => {
    const t = normalizeCallTree(frame('CALL', '0x0', { calls: [frame('CALL', '0x0', { calls: [frame('CALL', '0x0')] }), frame('CALL', '0x0')] }))!;
    expect(t.calls[0]!.calls[0]!.id).toBe('0.0.0');
    expect(t.calls[1]!.id).toBe('0.1');
    expect(t.calls[0]!.calls[0]!.depth).toBe(2);
  });
});

describe('countInternalCalls', () => {
  it('counts internal calls excluding the root', () => {
    expect(countInternalCalls(normalizeCallTree(anvilBorrow)!)).toBe(1);
    expect(countInternalCalls(normalizeCallTree(anvilDeposit)!)).toBe(0);
  });
});

describe('internalTransfers', () => {
  it('lists only value transfers that stuck', () => {
    const tree = normalizeCallTree(
      frame('CALL', '0x0', {
        calls: [
          frame('CALL', '0x5'),
          frame('DELEGATECALL', '0x7'),
          frame('CALL', '0x3', { error: 'out of gas' }),
          frame('CALL', '0x0', { calls: [frame('CALL', '0x2')] }),
          frame('CALL', '0x0', { error: 'execution reverted', calls: [frame('CALL', '0x9')] }),
          frame('CREATE', '0x4'),
          frame('SELFDESTRUCT', '0x1'),
          frame('STATICCALL', '0x0'),
        ],
      }),
    )!;
    expect(internalTransfers(tree).map((f) => f.value)).toEqual([5n, 2n, 4n, 1n]);
  });

  it('never includes the root', () => {
    expect(internalTransfers(normalizeCallTree(frame('CALL', '0x9'))!)).toEqual([]);
  });
});

describe('findRevertFrame', () => {
  it('returns the deepest failed frame', () => {
    const tree = normalizeCallTree(
      frame('CALL', '0x0', {
        error: 'execution reverted',
        calls: [frame('CALL', '0x0', { error: 'execution reverted', calls: [frame('CALL', '0x0', { error: 'invalid opcode' })] })],
      }),
    )!;
    expect(findRevertFrame(tree)!.id).toBe('0.0.0');
  });

  it('returns the root when only it failed, null when nothing failed', () => {
    expect(findRevertFrame(normalizeCallTree(anvilBorrow)!)!.id).toBe('0');
    expect(findRevertFrame(normalizeCallTree(anvilDeposit)!)).toBeNull();
  });
});

describe('countBlockInternalCalls', () => {
  const leaf = { from: '0x1', to: '0x2', type: 'CALL', value: '0x0' };
  const withOne = { ...leaf, calls: [leaf] };
  it('sums both item shapes', () =>
    expect(countBlockInternalCalls([{ result: withOne }, { txHash: '0xab', result: withOne }, { result: leaf }], 3)).toBe(2));
  it('null when an item has an error instead of a result', () =>
    expect(countBlockInternalCalls([{ result: withOne }, { txHash: '0xab', error: 'boom' }], 2)).toBeNull());
  it('null on length mismatch', () => expect(countBlockInternalCalls([{ result: withOne }], 2)).toBeNull());
  it('null when not an array', () => {
    expect(countBlockInternalCalls(null, 1)).toBeNull();
    expect(countBlockInternalCalls({ result: withOne }, 1)).toBeNull();
  });
});
