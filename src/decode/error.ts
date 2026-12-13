import { decodeErrorResult, toFunctionSelector } from 'viem'
import { formatAbiItem } from 'viem/utils'
import type { Abi } from 'viem'
import type { AbiError, Registry } from '../artifacts/types'
import { toDecodedArgs, type DecodedArg } from './value'

export const PANIC_REASONS: Record<number, string> = {
  0x01: 'assertion failed',
  0x11: 'arithmetic overflow or underflow',
  0x12: 'division or modulo by zero',
  0x21: 'invalid enum value',
  0x22: 'invalid storage byte array',
  0x31: 'pop on empty array',
  0x32: 'array index out of bounds',
  0x41: 'out of memory',
  0x51: 'call to zero-initialised function',
}

export type RevertDecoding =
  | { kind: 'error-string'; message: string }
  | { kind: 'panic'; code: number; reason: string }
  | { kind: 'custom'; name: string; signature: string; args: DecodedArg[]; source: 'abi' | 'selector' }
  | { kind: 'ambiguous'; selector: `0x${string}`; candidates: string[] }
  | { kind: 'empty' }
  | { kind: 'raw'; data: `0x${string}` }

type Custom = Extract<RevertDecoding, { kind: 'custom' }>

const ERROR_STRING = '0x08c379a0'
const PANIC = '0x4e487b71'

function tryCustom(err: AbiError, data: `0x${string}`, source: 'abi' | 'selector'): Custom | null {
  try {
    const { args } = decodeErrorResult({ abi: [err], data })
    return {
      kind: 'custom',
      name: err.name,
      signature: formatAbiItem(err),
      args: toDecodedArgs(err.inputs, (args ?? []) as readonly unknown[]),
      source,
    }
  } catch {
    return null
  }
}

export function decodeRevert(data: `0x${string}`, abi: Abi | null, registry: Registry | null): RevertDecoding {
  if (data === '0x') return { kind: 'empty' }
  const selector = data.slice(0, 10).toLowerCase() as `0x${string}`
  const raw: RevertDecoding = { kind: 'raw', data }

  if (selector === ERROR_STRING) {
    try {
      const r = decodeErrorResult({ data })
      if (r.errorName === 'Error') return { kind: 'error-string', message: (r.args as readonly [string])[0] }
    } catch {
      // fall through to raw
    }
    return raw
  }
  if (selector === PANIC) {
    try {
      const r = decodeErrorResult({ data })
      if (r.errorName === 'Panic') {
        const code = Number((r.args as readonly [bigint])[0])
        return { kind: 'panic', code, reason: PANIC_REASONS[code] ?? 'unknown panic code' }
      }
    } catch {
      // fall through to raw
    }
    return raw
  }

  if (abi) {
    const err = abi.find((i): i is AbiError => i.type === 'error' && toFunctionSelector(formatAbiItem(i)) === selector)
    if (err) {
      const decoded = tryCustom(err, data, 'abi')
      if (decoded) return decoded
    }
  }

  const candidates = registry?.errors.get(selector) ?? []
  if (candidates.length === 1) return tryCustom(candidates[0], data, 'selector') ?? raw
  if (candidates.length > 1) {
    return { kind: 'ambiguous', selector, candidates: candidates.map((e) => formatAbiItem(e)) }
  }
  return raw
}
