import { toFunctionSelector, type Abi } from 'viem';
import { formatAbiItem } from 'viem/utils';
import type { Registry } from '../../artifacts/types';
import { decodeRevert, type RevertDecoding } from '../../decode/error';
import type { DecodedValue } from '../../decode/value';
import { findRevertFrame, type CallFrame } from '../../trace/callTree';
import type { TxState } from '../../lib/txView';

export interface RevertInfo {
  text: string;
  decoding: RevertDecoding | null;
  source: 'trace' | 'replay' | 'none';
}

export const REPLAY_CAVEAT =
  'replayed at the previous block; may differ if earlier transactions in the same block changed state';

const NO_REASON = 'Reverted without a reason';
const REVERT_ERROR = /revert/i;

function valueText(v: DecodedValue): string {
  switch (v.kind) {
    case 'address':
    case 'bytes':
      return v.value;
    case 'int':
      return v.value.toString();
    case 'bool':
      return String(v.value);
    case 'string':
      return JSON.stringify(v.value);
    case 'array':
      return `[${v.items.map(valueText).join(', ')}]`;
    case 'tuple':
      return `(${v.fields.map((f) => valueText(f.value)).join(', ')})`;
  }
}

/** One-line text for a decoded revert. */
export function revertDecodingText(d: RevertDecoding): string {
  switch (d.kind) {
    case 'custom':
      return `${d.name}(${d.args.map((a, i) => `${a.name || `arg${i}`}: ${valueText(a.value)}`).join(', ')})`;
    case 'error-string':
      return d.message;
    case 'panic':
      return `Panic: ${d.reason} (0x${d.code.toString(16).padStart(2, '0')})`;
    case 'ambiguous':
      return `Reverted with error ${d.selector} (several errors match)`;
    case 'empty':
      return NO_REASON;
    case 'raw':
      return `Reverted with unknown error ${d.data.slice(0, 10)}`;
  }
}

function hasError(abi: Abi, selector: string): boolean {
  return abi.some((i) => i.type === 'error' && toFunctionSelector(formatAbiItem(i)) === selector);
}

/**
 * ABI for decoding revert data: the root `to` ABI when it declares the error, else the deepest
 * failed frame's ABI, else whichever exists. The registry index stays the fallback in decodeRevert.
 */
export function pickRevertAbi(data: `0x${string}` | null, rootAbi: Abi | null, frameAbi: Abi | null): Abi | null {
  if (!rootAbi) return frameAbi;
  if (!data || !frameAbi || data.length < 10) return rootAbi;
  return hasError(rootAbi, data.slice(0, 10).toLowerCase()) ? rootAbi : frameAbi;
}

/** The spec's revert-reason rule. Null when the transaction did not revert. */
export function revertInfo(args: {
  state: TxState;
  root: CallFrame | null;
  traceSupported: boolean | undefined;
  replayData: `0x${string}` | null | undefined;
  abi: Abi | null;
  registry: Registry | null;
  /** The call tree or replay is still loading: say "Reverted" rather than "reason unavailable". */
  loading?: boolean;
}): RevertInfo | null {
  const { state, root, replayData, abi, registry, loading } = args;
  if (state !== 'reverted') return null;

  if (root) {
    if (root.error !== null) {
      if (!REVERT_ERROR.test(root.error)) return { text: `Reverted: ${root.error}`, decoding: null, source: 'trace' };
      const decoding = decodeRevert(root.output, abi, registry);
      return { text: revertDecodingText(decoding), decoding, source: 'trace' };
    }
    const deepest = findRevertFrame(root);
    return { text: deepest?.error ? `Reverted: ${deepest.error}` : 'Reverted', decoding: null, source: 'trace' };
  }

  if (replayData) {
    const decoding = decodeRevert(replayData, abi, registry);
    return { text: revertDecodingText(decoding), decoding, source: 'replay' };
  }
  if (loading) return { text: 'Reverted', decoding: null, source: 'none' };
  return { text: 'Reverted (reason unavailable)', decoding: null, source: 'none' };
}
