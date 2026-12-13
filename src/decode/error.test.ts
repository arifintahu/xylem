import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { encodeErrorResult, parseAbi } from 'viem'
import { buildRegistry } from '../artifacts/registry'
import { parseArtifact } from '../artifacts/parse'
import { decodeRevert } from './error'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'))
const vault = parseArtifact('out/Vault.sol/Vault.json', fx('artifacts/out/Vault.sol/Vault.json'))!
const reg = buildRegistry([vault], [])
const borrowOutput = (fx('rpc/anvil-borrow-calltracer.json') as { output: `0x${string}` }).output

describe('decodeRevert', () => {
  it('decodes the custom error from the borrow trace output', () =>
    expect(decodeRevert(borrowOutput, vault.abi, reg)).toMatchObject({
      kind: 'custom',
      name: 'Insufficient',
      source: 'abi',
      args: [
        { name: 'required', value: { value: 2000000000000000000n } },
        { name: 'actual', value: { value: 1000000000000000000n } },
      ],
    }))

  it('uses the error index without an ABI', () =>
    expect(decodeRevert(borrowOutput, null, reg)).toMatchObject({ kind: 'custom', source: 'selector' }))

  it('decodes Error(string)', () => {
    const data = encodeErrorResult({ abi: parseAbi(['error Error(string)']), errorName: 'Error', args: ['nope'] })
    expect(decodeRevert(data, null, null)).toEqual({ kind: 'error-string', message: 'nope' })
  })

  it('decodes Panic(0x11)', () => {
    const data = encodeErrorResult({ abi: parseAbi(['error Panic(uint256)']), errorName: 'Panic', args: [0x11n] })
    expect(decodeRevert(data, null, null)).toEqual({
      kind: 'panic',
      code: 17,
      reason: 'arithmetic overflow or underflow',
    })
  })

  it('names unknown panic codes', () => {
    const data = encodeErrorResult({ abi: parseAbi(['error Panic(uint256)']), errorName: 'Panic', args: [0x99n] })
    expect(decodeRevert(data, null, null)).toMatchObject({ kind: 'panic', reason: 'unknown panic code' })
  })

  it('is ambiguous when two signatures share a selector', () => {
    const mk = (name: string, type: string) => ({
      name,
      sourcePath: name,
      abi: [{ type: 'error' as const, name, inputs: [{ name: '', type }] }],
      deployedBytecode: '0x' as const,
      immutables: [],
    })
    const r = buildRegistry([mk('burn', 'uint256'), mk('collate_propagate_storage', 'bytes16')], [])
    expect(decodeRevert(`0x42966c68${'00'.repeat(32)}`, null, r)).toMatchObject({ kind: 'ambiguous', selector: '0x42966c68' })
  })

  it('empty and unknown', () => {
    expect(decodeRevert('0x', null, null)).toEqual({ kind: 'empty' })
    expect(decodeRevert('0x12345678', null, reg).kind).toBe('raw')
    expect(decodeRevert('0x08c379a0', null, null).kind).toBe('raw')
  })
})
