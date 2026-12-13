import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { toFunctionSelector } from 'viem'
import { buildRegistry } from '../artifacts/registry'
import { parseArtifact } from '../artifacts/parse'
import type { ContractArtifact } from '../artifacts/types'
import { decodeCall, decodeReturn, methodLabel } from './call'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'))
const vault = parseArtifact('out/Vault.sol/Vault.json', fx('artifacts/out/Vault.sol/Vault.json'))!
const oracle = parseArtifact('out/Oracle.sol/Oracle.json', fx('artifacts/out/Oracle.sol/Oracle.json'))!
const reg = buildRegistry([vault, oracle], [])
const borrowInput = (fx('rpc/anvil-borrow-tx.json') as { input: `0x${string}` }).input

describe('decodeCall', () => {
  it('decodes with the resolved ABI', () =>
    expect(decodeCall(borrowInput, vault.abi, 'Vault', reg)).toMatchObject({
      status: 'decoded',
      name: 'borrow',
      signature: 'borrow(address,uint256)',
      source: 'abi',
      args: [
        { name: 'asset', value: { kind: 'address', value: '0x00000000000000000000000000000000000000a1' } },
        { name: 'amount', value: { kind: 'int', value: 1000000000000000000n } },
      ],
    }))

  it('falls back to the selector index when unresolved', () =>
    expect(decodeCall(borrowInput, null, null, reg)).toMatchObject({ status: 'decoded', source: 'selector' }))

  it('reports not-in-abi with a single candidate', () =>
    expect(decodeCall(borrowInput, oracle.abi, 'Oracle', reg)).toMatchObject({
      status: 'not-in-abi',
      contractName: 'Oracle',
      candidate: { name: 'borrow' },
    }))

  it('is ambiguous for two signatures sharing a selector', () => {
    // burn(uint256) and collate_propagate_storage(bytes16) both have selector 0x42966c68
    const mk = (name: string, fn: string, type: string): ContractArtifact => ({
      name,
      sourcePath: `${name}.json`,
      abi: [{ type: 'function', name: fn, inputs: [{ name: '', type }], outputs: [], stateMutability: 'nonpayable' }],
      deployedBytecode: '0x',
      immutables: [],
    })
    const r = buildRegistry([mk('A', 'burn', 'uint256'), mk('B', 'collate_propagate_storage', 'bytes16')], [])
    const data = `${toFunctionSelector('burn(uint256)')}${'00'.repeat(32)}` as `0x${string}`
    expect(decodeCall(data, null, null, r)).toEqual({
      status: 'ambiguous',
      selector: '0x42966c68',
      candidates: ['burn(uint256)', 'collate_propagate_storage(bytes16)'],
    })
  })

  it('falls back to raw when the data does not decode', () => {
    const short = `${borrowInput.slice(0, 10)}000000` as `0x${string}`
    expect(decodeCall(short, null, null, reg)).toEqual({ status: 'raw', selector: '0x4b8a3529' })
    expect(decodeCall(short, vault.abi, 'Vault', reg)).toEqual({ status: 'raw', selector: '0x4b8a3529' })
  })

  it('is raw with a null selector for short input and empty for 0x', () => {
    expect(decodeCall('0x1234', null, null, reg)).toEqual({ status: 'raw', selector: null })
    expect(decodeCall('0x', null, null, reg)).toEqual({ status: 'empty' })
  })

  it('labels methods', () => {
    expect(methodLabel(decodeCall('0x', null, null, reg), false)).toBe('Transfer')
    expect(methodLabel({ status: 'raw', selector: null }, true)).toBe('Create')
    expect(methodLabel(decodeCall('0xdeadbeef', null, null, reg), false)).toBe('0xdeadbeef')
    expect(methodLabel(decodeCall(borrowInput, vault.abi, 'Vault', reg), false)).toBe('borrow')
    expect(methodLabel(decodeCall(borrowInput, null, null, reg), false)).toBe('borrow')
  })

  it('labels a call not in the ABI with its raw selector, even with a candidate', () => {
    const d = decodeCall(borrowInput, oracle.abi, 'Oracle', reg)
    expect(d).toMatchObject({ status: 'not-in-abi', candidate: { name: 'borrow' } })
    expect(methodLabel(d, false)).toBe(borrowInput.slice(0, 10))
  })
})

describe('decodeReturn', () => {
  it('decodes a return value', () =>
    expect(
      decodeReturn(`0x${'00'.repeat(31)}02`, oracle.abi, 'getPrice')![0].value,
    ).toEqual({ kind: 'int', value: 2n, type: 'uint256' }))

  it('returns null on bad data or unknown function', () => {
    expect(decodeReturn('0x', oracle.abi, 'getPrice')).toBeNull()
    expect(decodeReturn('0x', oracle.abi, 'nope')).toBeNull()
    expect(decodeReturn('0x', null, 'getPrice')).toBeNull()
  })
})
