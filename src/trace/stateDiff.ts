export interface StorageChange {
  slot: `0x${string}`;
  before: `0x${string}`;
  after: `0x${string}`;
}

export interface AccountChange {
  address: `0x${string}`;
  balance: { before: bigint; after: bigint; delta: bigint } | null;
  nonce: { before: number; after: number } | null;
  /** Byte lengths; null when unchanged. */
  code: { before: number; after: number } | null;
  storage: StorageChange[];
}

type Obj = Record<string, unknown>;

const ZERO_WORD: `0x${string}` = `0x${'00'.repeat(32)}`;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function toBig(v: unknown): bigint {
  try {
    if (typeof v === 'number') return Number.isInteger(v) && v >= 0 ? BigInt(v) : 0n;
    if (typeof v === 'string' && /^0x[0-9a-f]*$/i.test(v)) return v.length > 2 ? BigInt(v) : 0n;
  } catch {
    // fall through
  }
  return 0n;
}

function codeLen(v: unknown): number {
  return typeof v === 'string' && /^0x([0-9a-f]{2})*$/i.test(v) ? (v.length - 2) / 2 : 0;
}

function word(v: unknown): `0x${string}` {
  return typeof v === 'string' && /^0x[0-9a-f]*$/i.test(v) ? (v.toLowerCase() as `0x${string}`) : ZERO_WORD;
}

function storageOf(acc: Obj | undefined): Obj {
  return acc && isObj(acc.storage) ? acc.storage : {};
}

function lowerKeys(m: unknown): Map<string, Obj> {
  const out = new Map<string, Obj>();
  if (!isObj(m)) return out;
  for (const [k, v] of Object.entries(m)) if (isObj(v)) out.set(k.toLowerCase(), v);
  return out;
}

/** Normalises a prestateTracer diff-mode result; feeRecipient (if any) is moved last. */
export function normalizeStateDiff(raw: unknown, feeRecipient?: string): AccountChange[] {
  if (!isObj(raw)) return [];
  const pre = lowerKeys(raw.pre);
  const post = lowerKeys(raw.post);
  const out: AccountChange[] = [];

  for (const [address, after] of post) {
    const before = pre.get(address);

    let balance: AccountChange['balance'] = null;
    if ('balance' in after) {
      const b = toBig(before?.balance);
      const a = toBig(after.balance);
      if (a !== b) balance = { before: b, after: a, delta: a - b };
    }

    let nonce: AccountChange['nonce'] = null;
    if ('nonce' in after) {
      const b = Number(toBig(before?.nonce));
      const a = Number(toBig(after.nonce));
      if (a !== b) nonce = { before: b, after: a };
    }

    let code: AccountChange['code'] = null;
    if ('code' in after) {
      const b = codeLen(before?.code);
      const a = codeLen(after.code);
      if (a !== b || before?.code !== after.code) code = { before: b, after: a };
    }

    const preStore = storageOf(before);
    const postStore = storageOf(after);
    const slots = new Set([...Object.keys(preStore), ...Object.keys(postStore)].map((s) => s.toLowerCase()));
    const get = (store: Obj, slot: string) => {
      const key = Object.keys(store).find((k) => k.toLowerCase() === slot);
      return key === undefined ? ZERO_WORD : word(store[key]);
    };
    const storage: StorageChange[] = [];
    for (const slot of [...slots].sort()) {
      const b = get(preStore, slot);
      const a = get(postStore, slot);
      if (b !== a) storage.push({ slot: slot as `0x${string}`, before: b, after: a });
    }

    if (balance || nonce || code || storage.length) {
      out.push({ address: address as `0x${string}`, balance, nonce, code, storage });
    }
  }

  out.sort((x, y) => (x.address < y.address ? -1 : x.address > y.address ? 1 : 0));
  const fee = feeRecipient?.toLowerCase();
  if (fee) {
    const i = out.findIndex((c) => c.address === fee);
    if (i >= 0) out.push(...out.splice(i, 1));
  }
  return out;
}
