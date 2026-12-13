export interface StorageChange {
  slot: `0x${string}`;
  before: `0x${string}`;
  after: `0x${string}`;
}

export interface AccountChange {
  address: `0x${string}`;
  /** True when the account exists only in `pre` (selfdestructed or emptied). */
  deleted: boolean;
  balance: { before: bigint; after: bigint; delta: bigint } | null;
  nonce: { before: number; after: number } | null;
  /** Byte lengths; null when unchanged. */
  code: { before: number; after: number } | null;
  storage: StorageChange[];
}

type Obj = Record<string, unknown>;

const ZERO_WORD: `0x${string}` = `0x${'00'.repeat(32)}`;
const HEX = /^0x[0-9a-f]*$/i;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Absent -> 0n; unparseable -> null (caller skips the field). */
function toBig(v: unknown): bigint | null {
  if (v === undefined) return 0n;
  if (typeof v === 'number') return Number.isSafeInteger(v) && v >= 0 ? BigInt(v) : null;
  if (typeof v === 'string' && HEX.test(v)) return v.length > 2 ? BigInt(v) : 0n;
  return null;
}

/** Absent -> '0x'; unparseable -> null. */
function toCode(v: unknown): string | null {
  if (v === undefined) return '0x';
  return typeof v === 'string' && /^0x([0-9a-f]{2})*$/i.test(v) ? v.toLowerCase() : null;
}

function toWord(v: unknown): `0x${string}` | null {
  if (v === undefined) return ZERO_WORD;
  if (typeof v !== 'string' || !HEX.test(v) || v.length > 66) return null;
  return `0x${v.slice(2).toLowerCase().padStart(64, '0')}`;
}

function lowerKeys(m: unknown): Map<string, Obj> {
  const out = new Map<string, Obj>();
  if (!isObj(m)) return out;
  for (const [k, v] of Object.entries(m)) if (isObj(v)) out.set(k.toLowerCase(), v);
  return out;
}

function slotMap(acc: Obj | undefined): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (!acc || !isObj(acc.storage)) return out;
  for (const [k, v] of Object.entries(acc.storage)) {
    const slot = toWord(k);
    if (slot) out.set(slot, v);
  }
  return out;
}

const codeBytes = (c: string) => (c.length - 2) / 2;

/**
 * Normalises a prestateTracer diff-mode result; feeRecipient (if any) is moved last.
 * An address only in `pre` was deleted: its post side is treated as empty.
 */
export function normalizeStateDiff(raw: unknown, feeRecipient?: string): AccountChange[] {
  if (!isObj(raw)) return [];
  const pre = lowerKeys(raw.pre);
  const post = lowerKeys(raw.post);
  const out: AccountChange[] = [];

  for (const address of new Set([...post.keys(), ...pre.keys()])) {
    const before = pre.get(address);
    const after = post.get(address);
    const deleted = after === undefined;
    // A field absent from `post` is unchanged, unless the whole account was deleted.
    const changed = (f: string) => deleted || (after !== undefined && f in after);

    let balance: AccountChange['balance'] = null;
    if (changed('balance')) {
      const b = toBig(before?.balance);
      const a = deleted ? 0n : toBig(after?.balance);
      if (b !== null && a !== null && a !== b) balance = { before: b, after: a, delta: a - b };
    }

    let nonce: AccountChange['nonce'] = null;
    if (changed('nonce')) {
      const b = toBig(before?.nonce);
      const a = deleted ? 0n : toBig(after?.nonce);
      if (b !== null && a !== null && a !== b) nonce = { before: Number(b), after: Number(a) };
    }

    let code: AccountChange['code'] = null;
    if (changed('code')) {
      const b = toCode(before?.code);
      const a = deleted ? '0x' : toCode(after?.code);
      if (b !== null && a !== null && a !== b) code = { before: codeBytes(b), after: codeBytes(a) };
    }

    const preStore = slotMap(before);
    const postStore = slotMap(after);
    const storage: StorageChange[] = [];
    for (const slot of [...new Set([...preStore.keys(), ...postStore.keys()])].sort()) {
      const b = toWord(preStore.get(slot));
      const a = toWord(postStore.get(slot)); // missing from post = zeroed
      if (b !== null && a !== null && a !== b) {
        storage.push({ slot: slot as `0x${string}`, before: b, after: a });
      }
    }

    if (balance || nonce || code || storage.length) {
      out.push({ address: address as `0x${string}`, deleted, balance, nonce, code, storage });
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
