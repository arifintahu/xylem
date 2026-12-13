import type { ByteRange } from './types'

/** Drop the trailing CBOR metadata; its byte length is in the last two bytes. */
export function stripMetadata(code: `0x${string}`): `0x${string}` {
  const hex = code.slice(2)
  if (hex.length < 4) return code
  const n = parseInt(hex.slice(-4), 16)
  if (Number.isNaN(n) || (n + 2) * 2 > hex.length) return code
  return `0x${hex.slice(0, hex.length - (n + 2) * 2)}`
}

/** Lowercase, zero each immutable range, then strip metadata. */
export function normalizeBytecode(
  code: `0x${string}`,
  immutables: ByteRange[] = [],
): `0x${string}` {
  let hex = code.slice(2).toLowerCase()
  for (const { start, length } of immutables) {
    const from = start * 2
    if (from >= hex.length) continue
    const to = Math.min(hex.length, from + length * 2)
    hex = hex.slice(0, from) + '0'.repeat(to - from) + hex.slice(to)
  }
  return stripMetadata(`0x${hex}`)
}
