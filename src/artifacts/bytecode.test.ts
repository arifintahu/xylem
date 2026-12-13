import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { normalizeBytecode, stripMetadata } from './bytecode'
import { parseArtifact } from './parse'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'))
const code = (p: string) => fx(p) as `0x${string}`

const vault = parseArtifact('out/Vault.sol/Vault.json', fx('artifacts/out/Vault.sol/Vault.json'))!
const hhVault = parseArtifact(
  'hardhat/contracts/Vault.sol/Vault.json',
  fx('artifacts/hardhat/contracts/Vault.sol/Vault.json'),
)!

describe('stripMetadata', () => {
  it('strips cbor metadata', () =>
    expect(stripMetadata('0x6001600155aabbcc0003')).toBe('0x6001600155'))
  it('leaves code alone when the length is implausible', () =>
    expect(stripMetadata('0x6001ffff')).toBe('0x6001ffff'))
  it('handles empty code', () => expect(stripMetadata('0x')).toBe('0x'))
  it('handles code shorter than the length field', () =>
    expect(stripMetadata('0x00')).toBe('0x00'))
})

describe('normalizeBytecode', () => {
  it('zeroes immutables before comparing', () =>
    expect(normalizeBytecode('0x60AABBCC60', [{ start: 1, length: 3 }])).toBe(
      normalizeBytecode('0x6011223360', [{ start: 1, length: 3 }]),
    ))
  it('does not throw on 0x or short code', () => {
    expect(normalizeBytecode('0x')).toBe('0x')
    expect(normalizeBytecode('0x6001', [{ start: 5, length: 32 }])).toBe('0x6001')
  })
  it('the deployed Vault matches its artifact once normalised', () => {
    const deployed = code('rpc/anvil-code-vault.json')
    expect(normalizeBytecode(deployed, vault.immutables)).toBe(
      normalizeBytecode(vault.deployedBytecode, vault.immutables),
    )
  })
  it('the deployed Oracle does not match the Vault artifact', () => {
    const deployed = code('rpc/anvil-code-oracle.json')
    expect(normalizeBytecode(deployed, vault.immutables)).not.toBe(
      normalizeBytecode(vault.deployedBytecode, vault.immutables),
    )
  })
  it('the deployed Hardhat Vault matches the Hardhat Vault artifact', () => {
    const deployed = code('rpc/hardhat-code-vault.json')
    expect(normalizeBytecode(deployed, hhVault.immutables)).toBe(
      normalizeBytecode(hhVault.deployedBytecode, hhVault.immutables),
    )
  })
})
