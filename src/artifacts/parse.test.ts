import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { normalizeBytecode } from './bytecode'
import { parseArtifact, parseBroadcast } from './parse'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'))

const vaultJson = fx('artifacts/out/Vault.sol/Vault.json')
const hhVaultJson = fx('artifacts/hardhat/contracts/Vault.sol/Vault.json')
const hhOracleJson = fx('artifacts/hardhat/contracts/Oracle.sol/Oracle.json')
const runLatest = fx('artifacts/broadcast/Deploy.s.sol/31337/run-latest.json')

describe('parseArtifact', () => {
  it('parses a Foundry artifact', () =>
    expect(parseArtifact('out/Vault.sol/Vault.json', vaultJson)).toMatchObject({
      name: 'Vault',
      sourcePath: 'out/Vault.sol/Vault.json',
      immutables: [expect.objectContaining({ length: 32 }), expect.objectContaining({ length: 32 })],
    }))
  it('parses a Hardhat 3 artifact with its immutables', () => {
    const a = parseArtifact('hardhat/contracts/Vault.sol/Vault.json', hhVaultJson)
    expect(a?.name).toBe('Vault')
    expect(a?.immutables).toEqual([
      { start: 221, length: 32 },
      { start: 664, length: 32 },
    ])
  })
  it('parses a Hardhat artifact without immutables', () =>
    expect(parseArtifact('x/Oracle.json', hhOracleJson)?.immutables).toEqual([]))
  it('parses a Hardhat 2 artifact with no immutableReferences', () => {
    const { immutableReferences: _omit, ...hh2 } = hhVaultJson as Record<string, unknown>
    void _omit
    expect(parseArtifact('p', { ...hh2, _format: 'hh-sol-artifact-1' })?.immutables).toEqual([])
  })
  it('rejects non-artifacts', () => {
    for (const j of [null, 'x', 1, [], {}, { abi: [] }, { abi: [], deployedBytecode: { object: '0x' } }])
      expect(parseArtifact('p', j)).toBeNull()
  })
  it('rejects an empty ABI with 0x bytecode (hardhat)', () =>
    expect(parseArtifact('p', { abi: [], deployedBytecode: '0x', contractName: 'I' })).toBeNull())
})

describe('parseBroadcast', () => {
  it('reads labels from a broadcast file', () => {
    const labels = parseBroadcast(runLatest)
    expect(labels.map((l) => l.name).sort()).toEqual(['Oracle', 'Vault'])
    for (const l of labels) expect(l.address).toBe(l.address.toLowerCase())
  })
  it('reads additionalContracts when named', () =>
    expect(
      parseBroadcast({
        transactions: [
          {
            transactionType: 'CALL',
            additionalContracts: [{ address: '0xABC', contractName: 'Child' }, { address: '0xdef' }],
          },
        ],
      }),
    ).toEqual([{ address: '0xabc', name: 'Child' }]))
  it('tolerates a broken broadcast file', () => {
    expect(parseBroadcast({ transactions: 'nope' })).toEqual([])
    expect(parseBroadcast(null)).toEqual([])
  })
})

describe('library links and range validation', () => {
  const v = vaultJson as { abi: unknown[]; deployedBytecode: { object: string } }
  const real = v.deployedBytecode.object
  const start = 100
  const placeholder = ['__', '$', 'ab'.repeat(17), '$', '__'].join('')
  const withLib = (slot: string) => ({
    abi: v.abi,
    deployedBytecode: {
      object: real.slice(0, 2 + start * 2) + slot + real.slice(2 + start * 2 + 40),
      linkReferences: { 'src/Lib.sol': { Lib: [{ start, length: 20 }] } },
    },
  })

  it('keeps a library-linked artifact and ignores the library address', () => {
    const a = parseArtifact('out/Vault.sol/Vault.json', withLib(placeholder))!
    expect(a.abi).toEqual(v.abi)
    expect(a.immutables).toContainEqual({ start, length: 20 })
    const linked = withLib('11'.repeat(20)).deployedBytecode.object as `0x${string}`
    expect(normalizeBytecode(linked, a.immutables)).toBe(
      normalizeBytecode(a.deployedBytecode, a.immutables),
    )
  })
  it('rejects bytecode that is still not hex', () =>
    expect(parseArtifact('p', withLib('zz'.repeat(20)))).toBeNull())
  it('ignores negative-start and zero-length ranges', () => {
    const j = {
      abi: v.abi,
      deployedBytecode: {
        object: real,
        immutableReferences: { '1': [{ start: -4, length: 32 }, { start: 4, length: 0 }] },
      },
    }
    expect(parseArtifact('p', j)?.immutables).toEqual([])
  })
})
