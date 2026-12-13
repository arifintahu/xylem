import { parseArtifact, parseBroadcast } from './parse'
import type { BroadcastLabel, ContractArtifact } from './types'

export interface CrawlResult {
  contracts: ContractArtifact[]
  labels: BroadcastLabel[]
  filesRead: number
  filesSkipped: number
  available: boolean
}

export interface CrawlCache {
  get(key: string): string | null
  set(key: string, value: string): void
}

const MAX_DEPTH = 8
const MAX_FILES = 5000
const MAX_CONCURRENT = 8
const MAX_FILE_BYTES = 5 * 1024 * 1024

interface Entry {
  name: string
  type: string
  mtime?: string
  size?: number
}

function toEntries(body: unknown): Entry[] | null {
  if (!Array.isArray(body)) return null
  const out: Entry[] = []
  for (const e of body) {
    if (typeof e !== 'object' || e === null) continue
    const r = e as Record<string, unknown>
    if (typeof r.name !== 'string' || typeof r.type !== 'string') continue
    out.push({
      name: r.name,
      type: r.type,
      mtime: typeof r.mtime === 'string' ? r.mtime : undefined,
      size: typeof r.size === 'number' ? r.size : undefined,
    })
  }
  return out
}

export async function crawlArtifacts(
  baseUrl: string,
  chainId: number,
  fetchFn: typeof fetch,
  cache?: CrawlCache,
): Promise<CrawlResult> {
  const base = baseUrl.replace(/\/+$/, '')
  const urlOf = (segs: string[]) => [base, ...segs.map(encodeURIComponent)].join('/')

  // Bounds in-flight requests (headers and body). A finishing task hands its slot
  // straight to the next waiter, so `active` never exceeds MAX_CONCURRENT.
  let active = 0
  const waiting: Array<() => void> = []
  async function limited<T>(task: () => Promise<T>): Promise<T> {
    if (active < MAX_CONCURRENT) active++
    else await new Promise<void>((r) => waiting.push(r))
    try {
      return await task()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  }

  /** Fetches a URL and reads its JSON body inside one slot. */
  const fetchJson = (url: string): Promise<unknown> =>
    limited(async () => {
      const res = await fetchFn(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return (await res.json()) as unknown
    })

  const contracts: ContractArtifact[] = []
  const labels: BroadcastLabel[] = []
  let filesRead = 0
  let filesSkipped = 0
  let fileBudget = MAX_FILES

  async function listDir(segs: string[]): Promise<Entry[] | null> {
    try {
      return toEntries(await fetchJson(urlOf(segs) + '/'))
    } catch {
      return null
    }
  }

  async function readFile(segs: string[], entry: Entry, isBroadcast: boolean) {
    const path = segs.join('/')
    const key = entry.mtime ? `xylem:artifact:v1:${path}:${entry.mtime}` : null
    let cached: string | null = null
    if (cache && key) {
      try {
        cached = cache.get(key)
      } catch {
        cached = null
      }
    }
    let value: unknown
    let serialised: string
    if (cached !== null) {
      try {
        value = JSON.parse(cached)
        serialised = cached
      } catch {
        cached = null
      }
    }
    if (cached === null) {
      try {
        const json = await fetchJson(urlOf(segs))
        value = isBroadcast ? parseBroadcast(json) : parseArtifact(path, json)
        serialised = JSON.stringify(value)
      } catch {
        filesSkipped++
        return
      }
      if (cache && key) {
        try {
          cache.set(key, serialised)
        } catch {
          // quota exceeded: ignore
        }
      }
    }
    if (value === null || value === undefined) {
      filesSkipped++
    } else if (isBroadcast) {
      filesRead++
      if (Array.isArray(value)) labels.push(...(value as BroadcastLabel[]))
    } else {
      filesRead++
      contracts.push(value as ContractArtifact)
    }
  }

  async function walk(segs: string[], entries: Entry[]): Promise<void> {
    // Foundry's broadcast/ sits at the root. Levels below it: 0 = broadcast/, 1 = <script>/, 2 = <chainId>/
    const below = segs[0] === 'broadcast' ? segs.length - 1 : -1
    const tasks: Array<Promise<void>> = []

    for (const e of entries) {
      const childSegs = [...segs, e.name]
      if (e.type === 'directory') {
        if (e.name === 'build-info') continue
        if (below < 0 && (e.name.endsWith('.t.sol') || e.name.endsWith('.s.sol'))) continue
        if (below === 1 && e.name !== String(chainId)) continue
        if (below === 2) continue
        if (childSegs.length > MAX_DEPTH) {
          filesSkipped++
          continue
        }
        tasks.push(
          (async () => {
            const listing = await listDir(childSegs)
            if (listing) await walk(childSegs, listing)
            else filesSkipped++
          })(),
        )
      } else if (e.type === 'file') {
        if (!e.name.endsWith('.json') || e.name.endsWith('.dbg.json')) continue
        if (below >= 0 && !(below === 2 && e.name === 'run-latest.json')) continue
        if (e.size !== undefined && e.size > MAX_FILE_BYTES) {
          filesSkipped++
          continue
        }
        if (fileBudget <= 0) {
          filesSkipped++
          continue
        }
        fileBudget--
        tasks.push(readFile(childSegs, e, below === 2))
      }
    }
    await Promise.all(tasks)
  }

  const root = await listDir([])
  if (!root) return { contracts: [], labels: [], filesRead: 0, filesSkipped: 0, available: false }
  await walk([], root)
  return { contracts, labels, filesRead, filesSkipped, available: true }
}
