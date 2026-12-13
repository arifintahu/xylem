import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { toEventSelector, toFunctionSelector } from 'viem'
import { buildRegistry } from './registry'
import { parseArtifact } from './parse'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'))
const foundryVault = parseArtifact('out/Vault.sol/Vault.json', fx('artifacts/out/Vault.sol/Vault.json'))!
const hardhatVault = parseArtifact(
  'hardhat/contracts/Vault.sol/Vault.json',
  fx('artifacts/hardhat/contracts/Vault.sol/Vault.json'),
)!
const oracle = parseArtifact('out/Oracle.sol/Oracle.json', fx('artifacts/out/Oracle.sol/Oracle.json'))!

describe('buildRegistry', () => {
  const reg = buildRegistry([foundryVault, oracle], [])

  it('indexes Vault.borrow by selector', () =>
    expect(reg.functions.get(toFunctionSelector('borrow(address,uint256)'))?.[0].name).toBe('borrow'))

  it('indexes the custom error and the event', () => {
    expect(reg.errors.get(toFunctionSelector('Insufficient(uint256,uint256)'))?.[0].name).toBe('Insufficient')
    expect(reg.events.get(toEventSelector('Deposited(address,uint256)'))?.[0].name).toBe('Deposited')
  })

  it('de-duplicates identical signatures across contracts', () => {
    const both = buildRegistry([foundryVault, hardhatVault], [])
    expect(both.functions.get(toFunctionSelector('borrow(address,uint256)'))).toHaveLength(1)
    expect(both.byName.get('Vault')).toHaveLength(2)
  })

  it('keeps different signatures that share a selector as separate candidates', () => {
    const abiA = [{ type: 'function', name: 'f', inputs: [{ type: 'uint256', name: 'a' }], outputs: [], stateMutability: 'nonpayable' }] as const
    const abiB = [{ type: 'function', name: 'f', inputs: [{ type: 'address', name: 'a' }], outputs: [], stateMutability: 'nonpayable' }] as const
    const mk = (name: string, abi: typeof abiA | typeof abiB) => ({ ...oracle, name, abi: [...abi] })
    const r = buildRegistry([mk('A', abiA), mk('B', abiB)], [])
    expect(r.functions.get(toFunctionSelector('f(uint256)'))).toHaveLength(1)
    expect(r.functions.get(toFunctionSelector('f(address)'))).toHaveLength(1)
  })

  it('last label for an address wins and addresses are lowercased', () => {
    const a = '0xAbCd000000000000000000000000000000000001' as const
    const r = buildRegistry([], [
      { address: a.toLowerCase() as `0x${string}`, name: 'First' },
      { address: a.toLowerCase() as `0x${string}`, name: 'Second' },
    ])
    expect(r.labels.get(a.toLowerCase())).toBe('Second')
  })
})
