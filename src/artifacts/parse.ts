import type { Abi } from 'viem'
import type { BroadcastLabel, ByteRange, ContractArtifact } from './types'

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

function ranges(refs: unknown): ByteRange[] {
  if (!isObj(refs)) return []
  const out: ByteRange[] = []
  for (const list of Object.values(refs)) {
    if (!Array.isArray(list)) continue
    for (const r of list) {
      if (
        isObj(r) &&
        Number.isInteger(r.start) &&
        Number.isInteger(r.length) &&
        (r.start as number) >= 0 &&
        (r.length as number) > 0
      )
        out.push({ start: r.start as number, length: r.length as number })
    }
  }
  return out
}

/** Link references: `{ "<file>": { "<lib>": [{ start, length }] } }`. */
function linkRanges(refs: unknown): ByteRange[] {
  if (!isObj(refs)) return []
  return Object.values(refs).flatMap((libs) => ranges(libs))
}

export function parseArtifact(path: string, json: unknown): ContractArtifact | null {
  if (!isObj(json) || !Array.isArray(json.abi)) return null
  const abi = json.abi as Abi

  let name: string
  let bytecode: unknown
  let immutables: ByteRange[]
  if (isObj(json.deployedBytecode) && typeof json.deployedBytecode.object === 'string') {
    // Foundry
    bytecode = json.deployedBytecode.object
    immutables = [
      ...ranges(json.deployedBytecode.immutableReferences),
      ...linkRanges(json.deployedBytecode.linkReferences),
    ]
    name = (path.split(/[\\/]/).pop() ?? path).replace(/\.json$/, '')
  } else if (typeof json.deployedBytecode === 'string' && typeof json.contractName === 'string') {
    // Hardhat 3 lists immutableReferences at top level; Hardhat 2 has none.
    bytecode = json.deployedBytecode
    immutables = [
      ...ranges(json.immutableReferences),
      ...linkRanges(json.deployedLinkReferences),
    ]
    name = json.contractName
  } else return null

  // Link ranges share `immutables`: both are zeroed identically before matching.
  if (typeof bytecode === 'string')
    bytecode = bytecode.replace(/__\$[0-9a-fA-F]{34}\$__/g, '0'.repeat(40))
  if (typeof bytecode !== 'string' || !/^0x([0-9a-fA-F]{2})*$/.test(bytecode)) return null
  if (abi.length === 0 && bytecode === '0x') return null
  return {
    name,
    sourcePath: path,
    abi,
    deployedBytecode: bytecode as `0x${string}`,
    immutables,
  }
}

export function parseBroadcast(json: unknown): BroadcastLabel[] {
  if (!isObj(json) || !Array.isArray(json.transactions)) return []
  const out: BroadcastLabel[] = []
  const add = (address: unknown, name: unknown) => {
    if (typeof address === 'string' && typeof name === 'string' && name)
      out.push({ address: address.toLowerCase() as `0x${string}`, name })
  }
  for (const tx of json.transactions) {
    if (!isObj(tx)) continue
    if (tx.transactionType === 'CREATE' || tx.transactionType === 'CREATE2')
      add(tx.contractAddress, tx.contractName)
    if (Array.isArray(tx.additionalContracts))
      for (const c of tx.additionalContracts) if (isObj(c)) add(c.address, c.contractName)
  }
  return out
}
