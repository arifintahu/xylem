import type { Abi, AbiEvent, AbiFunction } from 'viem'

export type AbiError = Extract<Abi[number], { type: 'error' }>

export interface ByteRange {
  start: number
  length: number
}

export interface ContractArtifact {
  name: string
  /** Path of the artifact file under the artifacts root. */
  sourcePath: string
  abi: Abi
  /** As compiled, not normalised. */
  deployedBytecode: `0x${string}`
  immutables: ByteRange[]
}

export interface BroadcastLabel {
  /** Lowercased. */
  address: `0x${string}`
  name: string
}

export interface Registry {
  contracts: ContractArtifact[]
  byName: Map<string, ContractArtifact[]>
  /** Key: 4-byte selector, lowercase, 0x-prefixed. */
  functions: Map<string, AbiFunction[]>
  errors: Map<string, AbiError[]>
  /** Key: topic0. */
  events: Map<string, AbiEvent[]>
  /** Lowercase address to name. */
  labels: Map<string, string>
}

export type Resolution =
  | { kind: 'contract'; name: string; abi: Abi; via: 'label' | 'bytecode' }
  | {
      kind: 'proxy'
      name: string | null
      /** True only when `name` came from a bytecode-verified contract; false for broadcast-label-only or null. */
      nameVerified: boolean
      implementation: `0x${string}`
      implementationName: string
      abi: Abi
    }
  /** Broadcast name, no matching artifact loaded. */
  | { kind: 'label-only'; name: string }
  | { kind: 'unresolved'; reason: 'eoa' | 'no-match' | 'ambiguous' }
