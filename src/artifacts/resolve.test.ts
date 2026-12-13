import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildRegistry } from './registry'
import { parseArtifact } from './parse'
import { EIP1967_IMPL_SLOT, resolveAddress, type ChainReader } from './resolve'
import type { ContractArtifact } from './types'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'))
const code = (n: 'oracle' | 'vault') => fx(`rpc/anvil-code-${n}.json`) as `0x${string}`

const vault = parseArtifact('out/Vault.sol/Vault.json', fx('artifacts/out/Vault.sol/Vault.json'))!
const oracle = parseArtifact('out/Oracle.sol/Oracle.json', fx('artifacts/out/Oracle.sol/Oracle.json'))!
const oracleAddr = '0x5fbdb2315678afecb367f032d93f642f64180aa3' as const
const vaultAddr = '0xe7f1725e7734ce288f8367e1bb143e90bb3f0512' as const
const proxyAddr = '0x00000000000000000000000000000000000000aa' as const
const ZERO = `0x${'0'.repeat(64)}` as const

const codes: Record<string, `0x${string}`> = {
  [oracleAddr]: code('oracle'),
  [vaultAddr]: code('vault'),
  [proxyAddr]: '0x363d3d373d3d3d363d73',
}
const chain: ChainReader = {
  getCode: async (a) => codes[a.toLowerCase()] ?? '0x',
  getStorageAt: async () => ZERO,
}
const labels = [
  { address: oracleAddr, name: 'Oracle' },
  { address: vaultAddr, name: 'Vault' },
]
const reg = buildRegistry([oracle, vault], labels)
const bare = buildRegistry([oracle, vault], [])

describe('resolveAddress', () => {
  it('labelled address with matching code', async () =>
    expect(await resolveAddress(vaultAddr, reg, chain)).toMatchObject({ kind: 'contract', name: 'Vault', via: 'label' }))

  it('unlabelled address resolves by bytecode', async () =>
    expect(await resolveAddress(vaultAddr, bare, chain)).toMatchObject({ kind: 'contract', name: 'Vault', via: 'bytecode' }))

  it('stale label is discarded', async () => {
    const r = buildRegistry([oracle, vault], [{ address: oracleAddr, name: 'Vault' }])
    expect(await resolveAddress(oracleAddr, r, chain)).toMatchObject({ kind: 'contract', name: 'Oracle', via: 'bytecode' })
  })

  it('label without artifact is name only', async () => {
    const x = '0x00000000000000000000000000000000000000bb' as const
    const r = buildRegistry([oracle, vault], [{ address: x, name: 'Ghost' }])
    const c: ChainReader = { ...chain, getCode: async () => '0x6001' }
    expect(await resolveAddress(x, r, c)).toEqual({ kind: 'label-only', name: 'Ghost' })
  })

  it('EOA', async () =>
    expect(await resolveAddress(proxyAddr, reg, { ...chain, getCode: async () => '0x' })).toEqual({ kind: 'unresolved', reason: 'eoa' }))

  it('unknown code', async () =>
    expect(await resolveAddress(proxyAddr, reg, chain)).toEqual({ kind: 'unresolved', reason: 'no-match' }))

  it('two different contracts with identical bytecode are ambiguous', async () => {
    const copy: ContractArtifact = { ...vault, name: 'Vault2' }
    const r = buildRegistry([vault, copy], [])
    expect(await resolveAddress(vaultAddr, r, chain)).toEqual({ kind: 'unresolved', reason: 'ambiguous' })
  })

  it('byte-identical artifacts with the same name count as one', async () => {
    const copy: ContractArtifact = { ...vault, sourcePath: 'other/Vault.json' }
    const r = buildRegistry([vault, copy], [])
    expect(await resolveAddress(vaultAddr, r, chain)).toMatchObject({ kind: 'contract', name: 'Vault' })
  })

  it('an interface-like artifact with 0x bytecode never matches', async () => {
    const iface: ContractArtifact = { ...vault, name: 'IVault', deployedBytecode: '0x', immutables: [] }
    const r = buildRegistry([iface, oracle, vault], [])
    expect(await resolveAddress(vaultAddr, r, chain)).toMatchObject({ kind: 'contract', name: 'Vault' })
    expect(await resolveAddress(proxyAddr, r, { ...chain, getCode: async () => '0x' })).toEqual({ kind: 'unresolved', reason: 'eoa' })
    expect(r.functions.size).toBeGreaterThan(0)
  })

  const proxied = (impl: `0x${string}`): ChainReader => ({
    ...chain,
    getStorageAt: async (a, slot) => {
      expect(slot).toBe(EIP1967_IMPL_SLOT)
      return a === proxyAddr ? (`0x${'0'.repeat(24)}${impl.slice(2)}` as const) : ZERO
    },
  })

  it('proxy resolves to the implementation ABI', async () => {
    const res = await resolveAddress(proxyAddr, bare, proxied(vaultAddr))
    expect(res).toMatchObject({ kind: 'proxy', name: null, nameVerified: false, implementationName: 'Vault', implementation: vaultAddr })
    expect(res.kind === 'proxy' && res.abi).toBe(vault.abi)
  })

  it('proxy check runs even when the proxy itself is labelled', async () => {
    const r = buildRegistry([oracle, vault], [{ address: proxyAddr, name: 'ERC1967Proxy' }])
    expect(await resolveAddress(proxyAddr, r, proxied(vaultAddr))).toMatchObject({
      kind: 'proxy',
      name: 'ERC1967Proxy',
      nameVerified: false,
      implementationName: 'Vault',
    })
  })

  it('an unresolvable implementation falls through to the proxy own result', async () => {
    const r = buildRegistry([oracle, vault], [{ address: proxyAddr, name: 'ERC1967Proxy' }])
    const unknown = '0x00000000000000000000000000000000000000cc' as const
    expect(await resolveAddress(proxyAddr, r, proxied(unknown))).toEqual({ kind: 'label-only', name: 'ERC1967Proxy' })
  })

  it('a failing storage read is treated as not a proxy', async () => {
    const c: ChainReader = {
      ...chain,
      getStorageAt: async () => {
        throw new Error('boom')
      },
    }
    expect(await resolveAddress(vaultAddr, reg, c)).toMatchObject({ kind: 'contract', name: 'Vault' })
  })

  it('a verified proxy name is flagged verified', async () => {
    const r = buildRegistry([oracle, vault], [])
    const implAt = oracleAddr
    const c: ChainReader = {
      ...chain,
      getCode: async (a) => (a === proxyAddr ? code('oracle') : chain.getCode(a)),
      getStorageAt: async (a) => (a === proxyAddr ? (`0x${'0'.repeat(24)}${vaultAddr.slice(2)}` as const) : ZERO),
    }
    void implAt
    expect(await resolveAddress(proxyAddr, r, c)).toMatchObject({ kind: 'proxy', name: 'Oracle', nameVerified: true })
  })

  it('a throwing implementation getCode falls back to the own result', async () => {
    const r = buildRegistry([oracle, vault], [{ address: proxyAddr, name: 'ERC1967Proxy' }])
    const c: ChainReader = {
      getCode: async (a) => {
        if (a === vaultAddr) throw new Error('boom')
        return chain.getCode(a)
      },
      getStorageAt: proxied(vaultAddr).getStorageAt,
    }
    expect(await resolveAddress(proxyAddr, r, c)).toEqual({ kind: 'label-only', name: 'ERC1967Proxy' })
  })

  it('Foundry and Hardhat Vault both loaded still resolve, not ambiguous', async () => {
    const hh = parseArtifact('hardhat/contracts/Vault.sol/Vault.json', fx('artifacts/hardhat/contracts/Vault.sol/Vault.json'))!
    const r = buildRegistry([oracle, vault, hh], [])
    expect(await resolveAddress(vaultAddr, r, chain)).toMatchObject({ kind: 'contract', name: 'Vault' })
  })

  it('a label name with two artifacts accepts the one that matches the code', async () => {
    const other: ContractArtifact = { ...oracle, name: 'Vault' }
    const r = buildRegistry([other, vault], labels)
    const res = await resolveAddress(vaultAddr, r, chain)
    expect(res).toMatchObject({ kind: 'contract', name: 'Vault', via: 'label' })
    expect(res.kind === 'contract' && res.abi).toBe(vault.abi)
  })
})
