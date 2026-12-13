import type { Abi } from 'viem'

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
