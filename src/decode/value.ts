import type { AbiParameter } from 'viem'

export type DecodedValue =
  | { kind: 'address'; value: `0x${string}` }
  | { kind: 'int'; value: bigint; type: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'string'; value: string }
  | { kind: 'bytes'; value: `0x${string}`; type: string }
  | { kind: 'array'; type: string; items: DecodedValue[] }
  | { kind: 'tuple'; type: string; fields: DecodedArg[] }

export interface DecodedArg {
  name: string
  type: string
  indexed?: boolean
  value: DecodedValue
}

const ARRAY_SUFFIX = /\[\d*\]$/

function toValue(param: AbiParameter, value: unknown): DecodedValue {
  const type = param.type
  if (ARRAY_SUFFIX.test(type)) {
    const itemParam = { ...param, type: type.replace(ARRAY_SUFFIX, '') } as AbiParameter
    return { kind: 'array', type, items: (value as readonly unknown[]).map((v) => toValue(itemParam, v)) }
  }
  if (type === 'tuple') {
    const components = (param as AbiParameter & { components: readonly AbiParameter[] }).components
    const values = value as Record<string, unknown> | readonly unknown[]
    const fieldValues = components.map((c, i) => (Array.isArray(values) ? values[i] : (values as Record<string, unknown>)[c.name ?? '']))
    return { kind: 'tuple', type, fields: toDecodedArgs(components, fieldValues) }
  }
  if (type === 'address') return { kind: 'address', value: (value as string).toLowerCase() as `0x${string}` }
  if (type === 'bool') return { kind: 'bool', value: value as boolean }
  if (type === 'string') return { kind: 'string', value: value as string }
  if (type.startsWith('bytes')) return { kind: 'bytes', value: value as `0x${string}`, type }
  return { kind: 'int', value: BigInt(value as bigint | number | string), type }
}

/** An indexed dynamic type is only a keccak hash in the log, so it renders as bytes32. */
function isHashedTopic(type: string): boolean {
  return type === 'string' || type === 'bytes' || type === 'tuple' || ARRAY_SUFFIX.test(type)
}

export function toDecodedArgs(
  params: readonly AbiParameter[],
  values: readonly unknown[],
  indexed?: boolean[],
): DecodedArg[] {
  return params.map((param, i) => {
    const arg: DecodedArg = {
      name: param.name ?? '',
      type: param.type,
      value:
        indexed?.[i] && isHashedTopic(param.type)
          ? { kind: 'bytes', value: values[i] as `0x${string}`, type: 'bytes32' }
          : toValue(param, values[i]),
    }
    if (indexed) arg.indexed = Boolean(indexed[i])
    return arg
  })
}
