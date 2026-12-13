import { describe, expect, it } from 'vitest';
import { encodeFunctionData, parseAbi } from 'viem';
import { buildRegistry } from '../../artifacts/registry';
import type { ContractArtifact } from '../../artifacts/types';
import { rowMethod, targetDeltaText, transactionsText } from './format';

describe('transactionsText', () => {
  it('counts transactions only when nothing else is known', () => {
    expect(transactionsText(0, null, null)).toBe('0 transactions');
    expect(transactionsText(1, null, null)).toBe('1 transaction');
    expect(transactionsText(3, 0, null)).toBe('3 transactions');
  });

  it('adds the failed count when known and non-zero', () => {
    expect(transactionsText(1, 1, null)).toBe('1 transaction (1 failed)');
  });

  it('adds internal calls with the right plural', () => {
    expect(transactionsText(1, 1, 1)).toBe('1 transaction (1 failed) and 1 internal call');
    expect(transactionsText(2, 0, 0)).toBe('2 transactions and 0 internal calls');
    expect(transactionsText(2, null, 4)).toBe('2 transactions and 4 internal calls');
  });

  it('says only "0 transactions" for an empty block', () => {
    expect(transactionsText(0, 0, 0)).toBe('0 transactions');
  });
});

describe('targetDeltaText', () => {
  it('formats with a sign and one decimal', () => {
    expect(targetDeltaText(-99.79362)).toBe('-99.8% vs target');
    expect(targetDeltaText(12.345)).toBe('+12.3% vs target');
  });

  it('drops the sign at zero', () => {
    expect(targetDeltaText(0)).toBe('0.0% vs target');
    expect(targetDeltaText(-0.01)).toBe('0.0% vs target');
  });

  it('returns null for null', () => {
    expect(targetDeltaText(null)).toBeNull();
  });
});

describe('rowMethod', () => {
  const abi = parseAbi(['function borrow(address asset, uint256 amount)', 'function deposit() payable']);
  const vault: ContractArtifact = { name: 'Vault', sourcePath: 'Vault.json', abi, deployedBytecode: '0x', immutables: [] };
  const registry = buildRegistry([vault], []);
  const to = '0x00000000000000000000000000000000000000a1' as const;
  const borrow = encodeFunctionData({ abi, functionName: 'borrow', args: [to, 2n] });

  it('labels contract creations "Create" without decoding the init code', () => {
    expect(rowMethod({ to: null, input: borrow }, null, null, registry)).toBe('Create');
  });

  it('decodes with the resolved ABI', () => {
    expect(rowMethod({ to, input: borrow }, abi, 'Vault', null)).toBe('borrow');
  });

  it('falls back to the selector index', () => {
    expect(rowMethod({ to, input: borrow }, null, null, registry)).toBe('borrow');
  });

  it('shows the selector when the resolved ABI lacks the function, even if another contract has it', () => {
    const other = parseAbi(['function getPrice() view returns (uint256)']);
    expect(rowMethod({ to, input: borrow }, other, 'Oracle', registry)).toBe(borrow.slice(0, 10));
  });

  it('shows the selector when nothing matches and Transfer for empty input', () => {
    expect(rowMethod({ to, input: '0xdeadbeef' }, null, null, null)).toBe('0xdeadbeef');
    expect(rowMethod({ to, input: '0x' }, null, null, null)).toBe('Transfer');
  });
});
