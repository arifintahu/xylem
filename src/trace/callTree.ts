export type CallType =
  | 'CALL'
  | 'STATICCALL'
  | 'DELEGATECALL'
  | 'CALLCODE'
  | 'CREATE'
  | 'CREATE2'
  | 'SELFDESTRUCT'
  | (string & {});

export interface CallFrame {
  /** Dotted path: root "0", children "0.0", "0.1", grandchildren "0.0.0". */
  id: string;
  type: CallType;
  from: `0x${string}`;
  /** null for a failed CREATE. */
  to: `0x${string}` | null;
  value: bigint;
  gas: bigint;
  gasUsed: bigint;
  input: `0x${string}`;
  output: `0x${string}`;
  error: string | null;
  /** `error` is set on this frame. */
  failed: boolean;
  /** This frame or an ancestor failed, so its effects were undone. */
  rolledBack: boolean;
  depth: number;
  calls: CallFrame[];
}

const TRANSFER_TYPES = new Set(['CALL', 'CREATE', 'CREATE2', 'SELFDESTRUCT']);

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function quantity(x: unknown): bigint {
  try {
    if (typeof x === 'number') return Number.isInteger(x) && x >= 0 ? BigInt(x) : 0n;
    if (typeof x === 'string' && /^0x[0-9a-fA-F]+$/.test(x)) return BigInt(x);
  } catch {
    // fall through
  }
  return 0n;
}

function address(x: unknown): `0x${string}` | null {
  return typeof x === 'string' && x.startsWith('0x') ? (x.toLowerCase() as `0x${string}`) : null;
}

function hexData(x: unknown): `0x${string}` {
  return typeof x === 'string' && x.startsWith('0x') ? (x as `0x${string}`) : '0x';
}

function build(raw: Record<string, unknown>, id: string, depth: number, parentFailed: boolean): CallFrame {
  const error = typeof raw.error === 'string' && raw.error !== '' ? raw.error : null;
  const failed = error !== null;
  const rolledBack = parentFailed || failed;
  const rawCalls = Array.isArray(raw.calls) ? raw.calls : [];
  const calls: CallFrame[] = [];
  rawCalls.forEach((c, i) => {
    if (isRecord(c)) calls.push(build(c, `${id}.${i}`, depth + 1, rolledBack));
  });
  return {
    id,
    type: typeof raw.type === 'string' ? raw.type.toUpperCase() : 'CALL',
    from: address(raw.from) ?? '0x',
    to: address(raw.to),
    value: quantity(raw.value),
    gas: quantity(raw.gas),
    gasUsed: quantity(raw.gasUsed),
    input: hexData(raw.input),
    output: hexData(raw.output),
    error,
    failed,
    rolledBack,
    depth,
    calls,
  };
}

/** Turns a `callTracer` result into a typed tree. Null when `raw` is not an object with `from`. */
export function normalizeCallTree(raw: unknown): CallFrame | null {
  if (!isRecord(raw) || typeof raw.from !== 'string') return null;
  return build(raw, '0', 0, false);
}

function walk(frame: CallFrame, visit: (f: CallFrame) => void): void {
  visit(frame);
  for (const c of frame.calls) walk(c, visit);
}

/**
 * Internal transfers: frames below the root with type CALL, CREATE, CREATE2 or
 * SELFDESTRUCT, `value > 0n` and `rolledBack === false`. Depth-first order.
 */
export function internalTransfers(root: CallFrame): CallFrame[] {
  const out: CallFrame[] = [];
  walk(root, (f) => {
    if (f !== root && TRANSFER_TYPES.has(f.type) && f.value > 0n && !f.rolledBack) out.push(f);
  });
  return out;
}

/** Internal call count: every frame except the root; failed frames are included. */
export function countInternalCalls(root: CallFrame): number {
  let n = 0;
  walk(root, () => n++);
  return n - 1;
}

/**
 * Sum of internal calls over a `debug_traceBlockByNumber` result (items `{ result }` or `{ txHash, result }`).
 * Null unless every transaction has a normalisable result: a partial sum would read as fact.
 */
export function countBlockInternalCalls(items: unknown, txCount: number): number | null {
  if (!Array.isArray(items) || items.length !== txCount) return null;
  let total = 0;
  for (const item of items) {
    const root = isRecord(item) ? normalizeCallTree(item.result) : null;
    if (!root) return null;
    total += countInternalCalls(root);
  }
  return total;
}

/** The deepest frame with an error (first in depth-first order on ties), else null. */
export function findRevertFrame(root: CallFrame): CallFrame | null {
  let best: CallFrame | null = null;
  walk(root, (f) => {
    if (f.failed && (best === null || f.depth > best.depth)) best = f;
  });
  return best;
}
