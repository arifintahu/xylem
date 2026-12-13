import { toEventSelector, toFunctionSelector } from 'viem'
import { formatAbiItem } from 'viem/utils'
import type { AbiEvent, AbiFunction } from 'viem'
import type { AbiError, BroadcastLabel, ContractArtifact, Registry } from './types'

function add<T extends AbiFunction | AbiError | AbiEvent>(
  index: Map<string, T[]>,
  seen: Set<string>,
  key: string,
  item: T,
): void {
  const sig = `${key}:${formatAbiItem(item)}`
  if (seen.has(sig)) return
  seen.add(sig)
  const list = index.get(key)
  if (list) list.push(item)
  else index.set(key, [item])
}

export function buildRegistry(contracts: ContractArtifact[], labels: BroadcastLabel[]): Registry {
  const registry: Registry = {
    contracts,
    byName: new Map(),
    functions: new Map(),
    errors: new Map(),
    events: new Map(),
    labels: new Map(),
  }
  const seen = new Set<string>()
  for (const c of contracts) {
    const named = registry.byName.get(c.name)
    if (named) named.push(c)
    else registry.byName.set(c.name, [c])
    for (const item of c.abi) {
      if (item.type === 'function') add(registry.functions, seen, toFunctionSelector(item), item)
      else if (item.type === 'error') add(registry.errors, seen, toFunctionSelector(formatAbiItem(item)), item)
      else if (item.type === 'event') add(registry.events, seen, toEventSelector(item), item)
    }
  }
  for (const l of labels) registry.labels.set(l.address.toLowerCase(), l.name)
  return registry
}
