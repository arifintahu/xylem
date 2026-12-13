import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { crawlArtifacts, type CrawlCache } from './crawl'

const fx = (p: string): unknown => JSON.parse(readFileSync(`test/fixtures/artifacts/${p}`, 'utf8'))
const vault = fx('out/Vault.sol/Vault.json')
const oracle = fx('out/Oracle.sol/Oracle.json')
const hhVault = fx('hardhat/contracts/Vault.sol/Vault.json')
const run = fx('broadcast/Deploy.s.sol/31337/run-latest.json')

const M = 'Sat, 13 Dec 2026 10:00:00 GMT'
const dir = (name: string) => ({ name, type: 'directory', mtime: M })
const file = (name: string, size = 100) => ({ name, type: 'file', mtime: M, size })

const base: Record<string, unknown> = {
  '/artifacts/': [dir('out'), dir('broadcast')],
  '/artifacts/out/': [dir('Vault.sol'), dir('Oracle.sol')],
  '/artifacts/out/Vault.sol/': [file('Vault.json')],
  '/artifacts/out/Vault.sol/Vault.json': vault,
  '/artifacts/out/Oracle.sol/': [file('Oracle.json')],
  '/artifacts/out/Oracle.sol/Oracle.json': oracle,
  '/artifacts/broadcast/': [dir('Deploy.s.sol')],
  '/artifacts/broadcast/Deploy.s.sol/': [dir('31337')],
  '/artifacts/broadcast/Deploy.s.sol/31337/': [file('run-latest.json'), file('run-1.json')],
  '/artifacts/broadcast/Deploy.s.sol/31337/run-latest.json': run,
}

function fake(tree: Record<string, unknown>, log: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input)
    log.push(url)
    if (!(url in tree)) return new Response('nope', { status: 404 })
    return new Response(JSON.stringify(tree[url]), { status: 200 })
  }) as typeof fetch
}

const mapCache = (m = new Map<string, string>()): CrawlCache => ({
  get: (k) => m.get(k) ?? null,
  set: (k, v) => void m.set(k, v),
})

describe('crawlArtifacts', () => {
  it('walks out/ and broadcast/ for the active chain', async () => {
    const r = await crawlArtifacts('/artifacts/', 31337, fake(base))
    expect(r.contracts.map((c) => c.name).sort()).toEqual(['Oracle', 'Vault'])
    expect(r.contracts.map((c) => c.sourcePath).sort()).toEqual([
      'out/Oracle.sol/Oracle.json',
      'out/Vault.sol/Vault.json',
    ])
    expect(r.labels).toHaveLength(2)
    expect(r.available).toBe(true)
  })

  it('ignores other chains, test and script outputs, build-info and .dbg.json', async () => {
    const log: string[] = []
    const tree = {
      ...base,
      '/artifacts/': [dir('out'), dir('broadcast'), dir('hardhat')],
      '/artifacts/out/': [dir('Vault.sol'), dir('Oracle.sol'), dir('Vault.t.sol'), dir('Deploy.s.sol'), dir('build-info')],
      '/artifacts/out/Vault.t.sol/': [file('Vault.json')],
      '/artifacts/out/Vault.t.sol/Vault.json': vault,
      '/artifacts/out/build-info/': [file('x.json')],
      '/artifacts/out/build-info/x.json': {},
      '/artifacts/broadcast/Deploy.s.sol/': [dir('31337'), dir('1')],
      '/artifacts/broadcast/Deploy.s.sol/1/': [file('run-latest.json')],
      '/artifacts/broadcast/Deploy.s.sol/1/run-latest.json': run,
      '/artifacts/hardhat/': [dir('contracts')],
      '/artifacts/hardhat/contracts/': [dir('Vault.sol')],
      '/artifacts/hardhat/contracts/Vault.sol/': [file('Vault.dbg.json'), file('notes.txt')],
      '/artifacts/hardhat/contracts/Vault.sol/Vault.dbg.json': hhVault,
    }
    const r = await crawlArtifacts('/artifacts/', 31337, fake(tree, log))
    expect(r.contracts.map((c) => c.name).sort()).toEqual(['Oracle', 'Vault'])
    expect(r.labels).toHaveLength(2)
    for (const bad of ['.t.sol', 'build-info', 'dbg', 'notes', '/out/Deploy.s.sol'])
      expect(log.filter((u) => u.includes(bad))).toEqual([])
    expect(log.filter((u) => u.includes('/broadcast/Deploy.s.sol/1'))).toEqual([])
    expect(log.filter((u) => u.includes('run-1.json'))).toEqual([])
  })

  it('reports unavailable when the mount is missing', async () => {
    expect(await crawlArtifacts('/artifacts/', 1, fake({}))).toEqual({
      contracts: [],
      labels: [],
      filesRead: 0,
      filesSkipped: 0,
      available: false,
    })
  })

  it('reports unavailable for a non-array root body or network error', async () => {
    expect((await crawlArtifacts('/artifacts/', 1, fake({ '/artifacts/': '<html>' }))).available).toBe(false)
    const boom = (() => Promise.reject(new Error('down'))) as typeof fetch
    expect((await crawlArtifacts('/artifacts/', 1, boom)).available).toBe(false)
  })

  it('skips a truncated file and keeps the rest', async () => {
    const f = (async (input: string | URL | Request) => {
      const url = String(input)
      if (url.endsWith('Vault.json')) return new Response('{"abi": [', { status: 200 })
      return fake(base)(input)
    }) as typeof fetch
    const r = await crawlArtifacts('/artifacts/', 31337, f)
    expect(r.contracts.map((c) => c.name)).toEqual(['Oracle'])
    expect(r.filesSkipped).toBe(1)
  })

  it('skips a file that 404s mid-crawl', async () => {
    const tree = { ...base }
    delete tree['/artifacts/out/Vault.sol/Vault.json']
    const r = await crawlArtifacts('/artifacts/', 31337, fake(tree))
    expect(r.contracts.map((c) => c.name)).toEqual(['Oracle'])
    expect(r.filesSkipped).toBe(1)
  })

  it('skips a file listed over 5 MB', async () => {
    const tree = { ...base, '/artifacts/out/Vault.sol/': [file('Vault.json', 6 * 1024 * 1024)] }
    const r = await crawlArtifacts('/artifacts/', 31337, fake(tree))
    expect(r.contracts.map((c) => c.name)).toEqual(['Oracle'])
    expect(r.filesSkipped).toBe(1)
  })

  it('stops at 5000 files without throwing', async () => {
    const many = Array.from({ length: 6000 }, (_, i) => file(`f${i}.json`))
    const tree: Record<string, unknown> = { '/artifacts/': many }
    for (const e of many) tree[`/artifacts/${e.name}`] = vault
    const r = await crawlArtifacts('/artifacts/', 1, fake(tree))
    expect(r.filesRead).toBeLessThanOrEqual(5000)
    expect(r.filesSkipped).toBeGreaterThanOrEqual(1000)
  })

  it('stops descending past depth 8', async () => {
    const tree: Record<string, unknown> = { '/artifacts/': [dir('d')] }
    let p = '/artifacts/'
    for (let i = 0; i < 12; i++) {
      p += 'd/'
      tree[p] = [dir('d')]
    }
    const log: string[] = []
    const r = await crawlArtifacts('/artifacts/', 1, fake(tree, log))
    expect(r.available).toBe(true)
    expect(r.filesSkipped).toBe(1)
    expect(log.length).toBeLessThanOrEqual(9)
  })

  it('never has more than 8 requests in flight', async () => {
    const many = Array.from({ length: 40 }, (_, i) => file(`f${i}.json`))
    let inFlight = 0
    let peak = 0
    const f = (async (input: string | URL | Request) => {
      const url = String(input)
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 2))
      inFlight--
      return new Response(JSON.stringify(url === '/artifacts/' ? many : vault), { status: 200 })
    }) as typeof fetch
    const r = await crawlArtifacts('/artifacts/', 1, f)
    expect(r.filesRead).toBe(40)
    expect(peak).toBeLessThanOrEqual(8)
    expect(peak).toBeGreaterThan(1)
  })

  it('does not treat a nested broadcast directory as Foundry broadcast output', async () => {
    const tree = {
      ...base,
      '/artifacts/out/': [dir('Vault.sol'), dir('Oracle.sol'), dir('src')],
      '/artifacts/out/src/': [dir('broadcast')],
      '/artifacts/out/src/broadcast/': [dir('Relay.sol'), dir('other')],
      '/artifacts/out/src/broadcast/Relay.sol/': [file('Relay.json')],
      '/artifacts/out/src/broadcast/Relay.sol/Relay.json': { ...(vault as object), contractName: 'Relay' },
      '/artifacts/out/src/broadcast/other/': [file('Other.json')],
      '/artifacts/out/src/broadcast/other/Other.json': { ...(oracle as object), contractName: 'Other' },
    }
    const r = await crawlArtifacts('/artifacts/', 31337, fake(tree))
    expect(r.contracts.map((c) => c.sourcePath)).toEqual(
      expect.arrayContaining([
        'out/src/broadcast/Relay.sol/Relay.json',
        'out/src/broadcast/other/Other.json',
      ]),
    )
  })

  it('bounds pending fetches, bodies included, across a nested tree', async () => {
    const dirs = Array.from({ length: 6 }, (_, i) => dir(`d${i}`))
    const files = Array.from({ length: 30 }, (_, i) => file(`f${i}.json`))
    let pending = 0
    let peak = 0
    const f = (async (input: string | URL | Request) => {
      const url = String(input)
      pending++
      peak = Math.max(peak, pending)
      const body = url === '/artifacts/' ? dirs : url.endsWith('/') ? files : vault
      await new Promise((r) => setTimeout(r, 1))
      return {
        ok: true,
        status: 200,
        json: async () => {
          await new Promise((r) => setTimeout(r, 1 + Math.random() * 3))
          pending--
          return body
        },
      } as unknown as Response
    }) as typeof fetch
    const r = await crawlArtifacts('/artifacts/', 1, f)
    expect(r.filesRead).toBe(180)
    expect(peak).toBeLessThanOrEqual(8)
    expect(peak).toBeGreaterThan(4)
  })

  it('does not refetch a cached file with the same mtime', async () => {
    const cache = mapCache()
    await crawlArtifacts('/artifacts/', 31337, fake(base), cache)
    const log: string[] = []
    const r = await crawlArtifacts('/artifacts/', 31337, fake(base, log), cache)
    expect(log.filter((u) => u.endsWith('.json'))).toEqual([])
    expect(r.contracts.map((c) => c.name).sort()).toEqual(['Oracle', 'Vault'])
    expect(r.labels).toHaveLength(2)
  })

  it('keys the session cache with a version prefix', async () => {
    const m = new Map<string, string>()
    await crawlArtifacts('/artifacts/', 31337, fake(base), mapCache(m))
    const keys = [...m.keys()]
    expect(keys.length).toBeGreaterThan(0)
    expect(keys.every((k) => k.startsWith('xylem:artifact:v1:'))).toBe(true)
  })

  it('refetches a file whose mtime changed', async () => {
    const cache = mapCache()
    await crawlArtifacts('/artifacts/', 31337, fake(base), cache)
    const log: string[] = []
    const tree = { ...base, '/artifacts/out/Vault.sol/': [{ ...file('Vault.json'), mtime: 'Sun, 14 Dec 2026 10:00:00 GMT' }] }
    await crawlArtifacts('/artifacts/', 31337, fake(tree, log), cache)
    expect(log.filter((u) => u.endsWith('.json'))).toEqual(['/artifacts/out/Vault.sol/Vault.json'])
  })

  it('survives a cache that throws on set', async () => {
    const cache: CrawlCache = {
      get: () => null,
      set: () => {
        throw new Error('quota')
      },
    }
    const r = await crawlArtifacts('/artifacts/', 31337, fake(base), cache)
    expect(r.contracts.map((c) => c.name).sort()).toEqual(['Oracle', 'Vault'])
    expect(r.labels).toHaveLength(2)
  })
})
