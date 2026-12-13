import { decodeEventLog, toEventSelector } from 'viem'
import { formatAbiItem } from 'viem/utils'
import type { Abi, AbiEvent } from 'viem'
import type { Registry } from '../artifacts/types'
import { toDecodedArgs, type DecodedArg } from './value'

type Decoded = { status: 'decoded'; name: string; signature: string; args: DecodedArg[]; source: 'abi' | 'selector' }

export type LogDecoding = Decoded | { status: 'ambiguous'; candidates: string[] } | { status: 'raw' }

interface RawLog {
  topics: readonly `0x${string}`[]
  data: `0x${string}`
}

function tryDecode(ev: AbiEvent, log: RawLog, source: 'abi' | 'selector'): Decoded | null {
  try {
    const { args } = decodeEventLog({
      abi: [ev],
      data: log.data,
      topics: log.topics as [`0x${string}`, ...`0x${string}`[]],
      strict: true,
    })
    const byName = (args ?? {}) as Record<string, unknown> | readonly unknown[]
    const values = ev.inputs.map((p, i) => (Array.isArray(byName) ? byName[i] : (byName as Record<string, unknown>)[p.name ?? '']))
    return {
      status: 'decoded',
      name: ev.name,
      signature: formatAbiItem(ev),
      args: toDecodedArgs(ev.inputs, values, ev.inputs.map((p) => Boolean(p.indexed))),
      source,
    }
  } catch {
    return null
  }
}

export function decodeLog(log: RawLog, abi: Abi | null, registry: Registry | null): LogDecoding {
  const topic0 = log.topics[0]?.toLowerCase()
  if (!topic0) return { status: 'raw' }

  if (abi) {
    const ev = abi.find((i): i is AbiEvent => i.type === 'event' && !i.anonymous && toEventSelector(i) === topic0)
    if (ev) {
      const decoded = tryDecode(ev, log, 'abi')
      if (decoded) return decoded
    }
  }

  const candidates = registry?.events.get(topic0) ?? []
  if (candidates.length === 1) return tryDecode(candidates[0], log, 'selector') ?? { status: 'raw' }
  if (candidates.length > 1) return { status: 'ambiguous', candidates: candidates.map((e) => formatAbiItem(e)) }
  return { status: 'raw' }
}
