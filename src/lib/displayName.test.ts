import { describe, expect, it } from 'vitest';
import { displayName, resolvedTitle, shortAddress } from './displayName';
import { findAddressByName } from './nameSearch';
import type { Registry } from '../artifacts/types';

const a = '0x38a024C0b412B9d1db8BC398140D00F5Af3093D4';

describe('shortAddress', () => {
  it('keeps 6 and 4 characters', () => expect(shortAddress(a)).toBe('0x38a0…93D4'));
});

describe('displayName', () => {
  it('contract', () =>
    expect(displayName(a, { kind: 'contract', name: 'MockERC20', abi: [], via: 'label' }).text).toBe('MockERC20 0x38a0…93D4'));
  it('contract has no note', () =>
    expect(displayName(a, { kind: 'contract', name: 'Vault', abi: [], via: 'bytecode' })).toEqual({ text: 'Vault 0x38a0…93D4' }));
  it('verified proxy', () =>
    expect(
      displayName(a, { kind: 'proxy', name: 'ERC1967Proxy', nameVerified: true, implementation: a, implementationName: 'Vault', abi: [] }),
    ).toEqual({ text: 'ERC1967Proxy → Vault 0x38a0…93D4' }));
  it('proxy without own name', () =>
    expect(
      displayName(a, { kind: 'proxy', name: null, nameVerified: false, implementation: a, implementationName: 'Vault', abi: [] }).text,
    ).toBe('Proxy → Vault 0x38a0…93D4'));
  it('proxy named only by broadcast carries the note', () =>
    expect(
      displayName(a, { kind: 'proxy', name: 'ERC1967Proxy', nameVerified: false, implementation: a, implementationName: 'Vault', abi: [] }),
    ).toEqual({ text: 'ERC1967Proxy → Vault 0x38a0…93D4', note: 'from broadcast, unverified' }));
  it('label only carries the note', () =>
    expect(displayName(a, { kind: 'label-only', name: 'Ghost' })).toEqual({ text: 'Ghost 0x38a0…93D4', note: 'from broadcast, unverified' }));
  it('unresolved shows the full address', () =>
    expect(displayName(a, { kind: 'unresolved', reason: 'no-match' })).toEqual({ text: a }));
  it('undefined shows the full address', () => expect(displayName(a, undefined)).toEqual({ text: a }));
});

describe('resolvedTitle', () => {
  it('contract', () => expect(resolvedTitle({ kind: 'contract', name: 'Vault', abi: [], via: 'bytecode' })).toBe('Vault'));
  it('unresolved', () => expect(resolvedTitle({ kind: 'unresolved', reason: 'eoa' })).toBeNull());
});

const art = (name: string) => ({ name, sourcePath: `${name}.json`, abi: [], deployedBytecode: '0x00' as const, immutables: [] });
const registry = (names: string[], labels: [string, string][]): Registry => ({
  contracts: names.map(art),
  byName: new Map(names.map((n) => [n, [art(n)]])),
  functions: new Map(),
  errors: new Map(),
  events: new Map(),
  labels: new Map(labels),
});

describe('findAddressByName', () => {
  const r = registry(['Vault', 'Token'], [['0xaaa', 'Vault'], ['0xbbb', 'Token'], ['0xccc', 'Token']]);
  it('matches case-insensitively', () => expect(findAddressByName('vault', r)).toBe('0xaaa'));
  it('several labels: the first', () => expect(findAddressByName('TOKEN', r)).toBe('0xbbb'));
  it('no artifact of that name', () => expect(findAddressByName('nope', r)).toBeNull());
  it('artifact without a deployment', () => expect(findAddressByName('vault', registry(['Vault'], []))).toBeNull());
  it('no registry', () => expect(findAddressByName('vault', null)).toBeNull());
});
