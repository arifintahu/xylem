import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildRegistry } from '../artifacts/registry'
import { parseArtifact } from '../artifacts/parse'
import { decodeLog } from './event'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/${p}`, 'utf8'))
const vault = parseArtifact('out/Vault.sol/Vault.json', fx('artifacts/out/Vault.sol/Vault.json'))!
const reg = buildRegistry([vault], [])
const log = (fx('rpc/anvil-deposit-receipt.json') as { logs: { topics: `0x${string}`[]; data: `0x${string}` }[] }).logs[0]

describe('decodeLog', () => {
  it('decodes Deposited with user marked indexed', () =>
    expect(decodeLog(log, vault.abi, reg)).toMatchObject({
      status: 'decoded',
      name: 'Deposited',
      source: 'abi',
      args: [
        { name: 'user', indexed: true },
        { name: 'amount', indexed: false, value: { value: 10n ** 18n } },
      ],
    }))

  it('uses the event index without an ABI', () =>
    expect(decodeLog(log, null, reg)).toMatchObject({ status: 'decoded', name: 'Deposited', source: 'selector' }))

  it('falls back to raw on a topic count mismatch', () => {
    const bad = { ...log, topics: [log.topics[0]] }
    expect(decodeLog(bad, vault.abi, reg)).toEqual({ status: 'raw' })
    expect(decodeLog(bad, null, reg)).toEqual({ status: 'raw' })
  })

  it('is raw for an unknown topic and for no topics', () => {
    expect(decodeLog({ topics: [`0x${'11'.repeat(32)}`], data: '0x' }, null, reg)).toEqual({ status: 'raw' })
    expect(decodeLog({ topics: [], data: '0x' }, null, reg)).toEqual({ status: 'raw' })
  })
})
