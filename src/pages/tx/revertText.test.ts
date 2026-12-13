import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { encodeErrorResult, parseAbi } from 'viem';
import { buildRegistry } from '../../artifacts/registry';
import { parseArtifact } from '../../artifacts/parse';
import { normalizeCallTree, type CallFrame } from '../../trace/callTree';
import { pickRevertAbi, revertInfo } from './revertText';
import { txTypeLabel } from './format';

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'));
const vault = parseArtifact('out/Vault.sol/Vault.json', fx('artifacts/out/Vault.sol/Vault.json'))!;
const registry = buildRegistry([vault], []);
const borrow = normalizeCallTree(fx('rpc/anvil-borrow-calltracer.json'))!;
const INSUFFICIENT = 'Insufficient(required: 2000000000000000000, actual: 1000000000000000000)';

const base = { state: 'reverted' as const, root: null, traceSupported: undefined, replayData: undefined, abi: null, registry: null };
const withRoot = (patch: Partial<CallFrame>): CallFrame => ({ ...borrow, ...patch });

describe('revertInfo', () => {
  it('is null unless the transaction reverted', () => {
    expect(revertInfo({ ...base, state: 'success', root: borrow, traceSupported: true })).toBeNull();
    expect(revertInfo({ ...base, state: 'pending' })).toBeNull();
  });

  it('decodes the borrow trace output into the custom error text', () =>
    expect(revertInfo({ ...base, root: borrow, traceSupported: true, abi: vault.abi, registry })).toMatchObject({
      text: INSUFFICIENT,
      source: 'trace',
      decoding: { kind: 'custom', name: 'Insufficient' },
    }));

  it('uses the error index without an ABI', () =>
    expect(revertInfo({ ...base, root: borrow, traceSupported: true, registry })!.text).toBe(INSUFFICIENT));

  it('says "Reverted without a reason" for empty output', () =>
    expect(revertInfo({ ...base, root: withRoot({ output: '0x' }), traceSupported: true })).toEqual({
      text: 'Reverted without a reason',
      decoding: { kind: 'empty' },
      source: 'trace',
    }));

  it('shows a non-revert error as is', () =>
    expect(revertInfo({ ...base, root: withRoot({ error: 'out of gas', output: '0x' }), traceSupported: true })).toEqual({
      text: 'Reverted: out of gas',
      decoding: null,
      source: 'trace',
    }));

  it('treats any error mentioning revert as a revert', () => {
    for (const error of ['execution reverted: custom reason', 'Reverted']) {
      expect(revertInfo({ ...base, root: withRoot({ error }), traceSupported: true, registry })!.text).toBe(INSUFFICIENT);
      expect(revertInfo({ ...base, root: withRoot({ error, output: '0x' }), traceSupported: true })!.text).toBe(
        'Reverted without a reason',
      );
    }
  });

  it('says only "Reverted" while the reason is still loading', () => {
    expect(revertInfo({ ...base, loading: true })).toEqual({ text: 'Reverted', decoding: null, source: 'none' });
    expect(revertInfo({ ...base, root: borrow, traceSupported: true, registry, loading: true })!.text).toBe(INSUFFICIENT);
  });

  it('falls back to the deepest failed frame when the root has no error', () => {
    const child = { ...borrow.calls[0], error: 'invalid opcode', failed: true };
    const root = withRoot({ error: null, failed: false, calls: [child] });
    expect(revertInfo({ ...base, root, traceSupported: true })!.text).toBe('Reverted: invalid opcode');
    expect(revertInfo({ ...base, root: withRoot({ error: null, failed: false, calls: [] }), traceSupported: true })!.text).toBe('Reverted');
  });

  it('never uses replay data when a trace is present', () =>
    expect(revertInfo({ ...base, root: borrow, traceSupported: true, replayData: '0x', registry })!.source).toBe('trace'));

  it('decodes replay data when there is no trace', () =>
    expect(revertInfo({ ...base, traceSupported: false, replayData: borrow.output, registry })).toMatchObject({
      text: INSUFFICIENT,
      source: 'replay',
    }));

  it('formats Error(string) and Panic', () => {
    const msg = encodeErrorResult({ abi: parseAbi(['error Error(string)']), errorName: 'Error', args: ['nope'] });
    const panic = encodeErrorResult({ abi: parseAbi(['error Panic(uint256)']), errorName: 'Panic', args: [0x11n] });
    expect(revertInfo({ ...base, traceSupported: false, replayData: msg })!.text).toBe('nope');
    expect(revertInfo({ ...base, traceSupported: false, replayData: panic })!.text).toBe(
      'Panic: arithmetic overflow or underflow (0x11)',
    );
  });

  it('says the reason is unavailable when nothing is known', () => {
    const none = { text: 'Reverted (reason unavailable)', decoding: null, source: 'none' };
    expect(revertInfo({ ...base, traceSupported: false, replayData: null })).toEqual(none);
    expect(revertInfo(base)).toEqual(none);
  });
});

describe('pickRevertAbi', () => {
  const other = parseAbi(['error Other(uint256)']);
  it('keeps the root ABI when it has the error', () => expect(pickRevertAbi(borrow.output, vault.abi, other)).toBe(vault.abi));
  it('uses the failed frame ABI when the root ABI lacks the error', () =>
    expect(pickRevertAbi(borrow.output, other, vault.abi)).toBe(vault.abi));
  it('uses whichever ABI exists', () => {
    expect(pickRevertAbi(borrow.output, null, vault.abi)).toBe(vault.abi);
    expect(pickRevertAbi(borrow.output, other, null)).toBe(other);
    expect(pickRevertAbi(null, null, null)).toBeNull();
  });
  it('keeps the root ABI without revert data', () => expect(pickRevertAbi(null, other, vault.abi)).toBe(other));
});

describe('txTypeLabel', () => {
  it('names the known types', () => {
    expect(txTypeLabel('legacy')).toBe('0 (Legacy)');
    expect(txTypeLabel('eip2930')).toBe('1 (EIP-2930)');
    expect(txTypeLabel('eip1559')).toBe('2 (EIP-1559)');
    expect(txTypeLabel('eip4844')).toBe('3 (EIP-4844)');
    expect(txTypeLabel('eip7702')).toBe('4 (EIP-7702)');
  });
  it('shows unknown types as given', () => expect(txTypeLabel('0x7e')).toBe('0x7e'));
});
