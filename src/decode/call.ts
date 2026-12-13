import { decodeFunctionData, decodeFunctionResult, toFunctionSelector } from 'viem'
import { formatAbiItem } from 'viem/utils'
import type { Abi, AbiFunction } from 'viem'
import type { Registry } from '../artifacts/types'
import { toDecodedArgs, type DecodedArg } from './value'

type Decoded = { status: 'decoded'; name: string; signature: string; args: DecodedArg[]; source: 'abi' | 'selector' }

export type CallDecoding =
  | Decoded
  | { status: 'not-in-abi'; contractName: string; selector: `0x${string}`; candidate: Decoded | null }
  | { status: 'ambiguous'; selector: `0x${string}`; candidates: string[] }
  | { status: 'raw'; selector: `0x${string}` | null }
  | { status: 'empty' }

function tryDecode(fn: AbiFunction, input: `0x${string}`, source: 'abi' | 'selector'): Decoded | null {
  try {
    const { args } = decodeFunctionData({ abi: [fn], data: input })
    return {
      status: 'decoded',
      name: fn.name,
      signature: formatAbiItem(fn),
      args: toDecodedArgs(fn.inputs, (args ?? []) as readonly unknown[]),
      source,
    }
  } catch {
    return null
  }
}

export function decodeCall(
  input: `0x${string}`,
  abi: Abi | null,
  contractName: string | null,
  registry: Registry | null,
): CallDecoding {
  if (input === '0x') return { status: 'empty' }
  if (input.length < 10) return { status: 'raw', selector: null }
  const selector = input.slice(0, 10).toLowerCase() as `0x${string}`
  const fromRegistry = registry?.functions.get(selector) ?? []

  if (abi) {
    const fn = abi.find((i): i is AbiFunction => i.type === 'function' && toFunctionSelector(i) === selector)
    if (fn) {
      const decoded = tryDecode(fn, input, 'abi')
      if (decoded) return decoded
      return { status: 'raw', selector }
    }
    const candidate = fromRegistry.length === 1 ? tryDecode(fromRegistry[0], input, 'selector') : null
    return { status: 'not-in-abi', contractName: contractName ?? '', selector, candidate }
  }

  if (fromRegistry.length === 1) return tryDecode(fromRegistry[0], input, 'selector') ?? { status: 'raw', selector }
  if (fromRegistry.length > 1) {
    return { status: 'ambiguous', selector, candidates: fromRegistry.map((f) => formatAbiItem(f)) }
  }
  return { status: 'raw', selector }
}

export function decodeReturn(output: `0x${string}`, abi: Abi | null, functionName: string): DecodedArg[] | null {
  if (!abi) return null
  const fns = abi.filter((i): i is AbiFunction => i.type === 'function' && i.name === functionName)
  if (fns.length !== 1) return null
  const fn = fns[0]
  try {
    const result = decodeFunctionResult({ abi: [fn], functionName, data: output })
    const values = fn.outputs.length === 0 ? [] : fn.outputs.length === 1 ? [result] : (result as readonly unknown[])
    return toDecodedArgs(fn.outputs, values)
  } catch {
    return null
  }
}

export function methodLabel(d: CallDecoding, isCreate: boolean): string {
  if (d.status === 'decoded') return d.name
  if (d.status === 'not-in-abi' && d.candidate) return d.candidate.name
  if (d.status === 'empty') return 'Transfer'
  if (isCreate) return 'Create'
  if (d.status === 'raw') return d.selector ?? '0x'
  if (d.status === 'ambiguous' || d.status === 'not-in-abi') return d.selector
  return '0x'
}
