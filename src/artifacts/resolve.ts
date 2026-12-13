import { normalizeBytecode } from './bytecode'
import type { Abi } from 'viem'
import type { ContractArtifact, Registry, Resolution } from './types'

export interface ChainReader {
  getCode(address: `0x${string}`): Promise<`0x${string}`>
  getStorageAt(address: `0x${string}`, slot: `0x${string}`): Promise<`0x${string}`>
}

export const EIP1967_IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc'

/** Artifact side of the comparison, computed once per registry. */
const normalizedCache = new WeakMap<Registry, Map<ContractArtifact, string>>()

function normalizedArtifacts(registry: Registry): Map<ContractArtifact, string> {
  let m = normalizedCache.get(registry)
  if (!m) {
    m = new Map()
    for (const a of registry.contracts) {
      const n = normalizeBytecode(a.deployedBytecode, a.immutables)
      if (n !== '0x') m.set(a, n)
    }
    normalizedCache.set(registry, m)
  }
  return m
}

type Identified =
  | { kind: 'contract'; name: string; abi: Abi; via: 'label' | 'bytecode' }
  | { kind: 'label-only'; name: string }
  | { kind: 'unresolved'; reason: 'no-match' | 'ambiguous' }

function identify(
  address: `0x${string}`,
  code: `0x${string}`,
  registry: Registry,
): Identified {
  const normalized = normalizedArtifacts(registry)
  const matches = (a: ContractArtifact): boolean =>
    normalized.get(a) === normalizeBytecode(code, a.immutables)

  const label = registry.labels.get(address.toLowerCase())
  if (label !== undefined) {
    const named = registry.byName.get(label)
    if (!named || named.length === 0) return { kind: 'label-only', name: label }
    const hit = named.find(matches)
    if (hit) return { kind: 'contract', name: hit.name, abi: hit.abi, via: 'label' }
    // Stale label: fall through to bytecode matching.
  }

  const hits = [...normalized.keys()].filter(matches)
  const names = new Set(hits.map((a) => a.name))
  if (names.size > 1) return { kind: 'unresolved', reason: 'ambiguous' }
  if (hits.length === 0) return { kind: 'unresolved', reason: 'no-match' }
  return { kind: 'contract', name: hits[0].name, abi: hits[0].abi, via: 'bytecode' }
}

async function readImplementation(
  address: `0x${string}`,
  chain: ChainReader,
): Promise<`0x${string}` | null> {
  let word: `0x${string}`
  try {
    word = await chain.getStorageAt(address, EIP1967_IMPL_SLOT)
  } catch {
    return null
  }
  if (!/^0x[0-9a-fA-F]+$/.test(word) || /^0x0+$/.test(word)) return null
  return `0x${word.slice(2).padStart(64, '0').slice(-40).toLowerCase()}`
}

/** Rejects only when reading the address's own code fails. */
export async function resolveAddress(
  address: `0x${string}`,
  registry: Registry,
  chain: ChainReader,
): Promise<Resolution> {
  const code = await chain.getCode(address)
  if (code === '0x') return { kind: 'unresolved', reason: 'eoa' }

  const own = identify(address, code, registry)

  const implementation = await readImplementation(address, chain)
  if (implementation) {
    let implCode: `0x${string}` = '0x'
    try {
      implCode = await chain.getCode(implementation)
    } catch {
      // Fall back to the address's own resolution.
    }
    if (implCode !== '0x') {
      const impl = identify(implementation, implCode, registry)
      if (impl.kind === 'contract') {
        return {
          kind: 'proxy',
          name: own.kind === 'contract' || own.kind === 'label-only' ? own.name : null,
          nameVerified: own.kind === 'contract',
          implementation,
          implementationName: impl.name,
          abi: impl.abi,
        }
      }
    }
  }
  return own
}
