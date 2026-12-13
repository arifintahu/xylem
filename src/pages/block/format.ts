import type { Abi } from 'viem';
import type { Registry } from '../../artifacts/types';
import { decodeCall, methodLabel } from '../../decode/call';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "n transactions (k failed) and m internal calls"; unknown parts are left out. */
export function transactionsText(count: number, failed: number | null, internalCalls: number | null): string {
  let text = plural(count, 'transaction');
  if (failed !== null && failed > 0) text += ` (${failed} failed)`;
  if (internalCalls !== null && count > 0) text += ` and ${plural(internalCalls, 'internal call')}`;
  return text;
}

/** Gas used versus target, signed, one decimal: "-99.8% vs target". */
export function targetDeltaText(delta: number | null): string | null {
  if (delta === null) return null;
  const rounded = Math.round(delta * 10) / 10;
  if (rounded === 0) return '0.0% vs target';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)}% vs target`;
}

/** Method column text; creations are never decoded (input is init code). */
export function rowMethod(
  tx: { to: `0x${string}` | null; input: `0x${string}` },
  abi: Abi | null,
  contractName: string | null,
  registry: Registry | null,
): string {
  if (tx.to === null) return methodLabel({ status: 'raw', selector: null }, true);
  return methodLabel(decodeCall(tx.input, abi, contractName, registry), false);
}
