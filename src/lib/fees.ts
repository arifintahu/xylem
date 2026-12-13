export interface TxFees {
  fee: bigint;
  gasPrice: bigint;
  baseFee: bigint | null;
  priorityFee: bigint | null;
  burnt: bigint | null;
  gasUsedPct: number | null;
}

export function txFees(input: {
  gasUsed: bigint;
  gasLimit: bigint;
  effectiveGasPrice?: bigint | null;
  gasPrice?: bigint | null;
  baseFeePerGas?: bigint | null;
}): TxFees | null {
  const gasPrice = input.effectiveGasPrice ?? input.gasPrice ?? null;
  if (gasPrice === null) return null;
  const baseFee = input.baseFeePerGas ?? null;
  const priority = baseFee === null ? null : gasPrice > baseFee ? gasPrice - baseFee : 0n;
  return {
    fee: input.gasUsed * gasPrice,
    gasPrice,
    baseFee,
    priorityFee: priority,
    burnt: baseFee === null ? null : baseFee * input.gasUsed,
    gasUsedPct: input.gasLimit === 0n ? null : Number((input.gasUsed * 10000n) / input.gasLimit) / 100,
  };
}

export interface BlockFees {
  reward: bigint | null;
  burnt: bigint | null;
  failed: number | null;
}

export function blockFees(
  block: { baseFeePerGas?: bigint | null; gasUsed: bigint },
  receipts: Array<{ gasUsed: bigint; effectiveGasPrice?: bigint | null; status: 'success' | 'reverted' }> | null,
): BlockFees {
  const baseFee = block.baseFeePerGas ?? null;
  const burnt = baseFee === null ? null : baseFee * block.gasUsed;
  if (!receipts) return { reward: null, burnt, failed: null };
  let reward = 0n;
  let failed = 0;
  let priced = true;
  for (const r of receipts) {
    if (r.effectiveGasPrice == null) priced = false;
    const price = r.effectiveGasPrice ?? 0n;
    // A tip below zero (price under base fee) counts as 0, never as a refund.
    const tip = baseFee === null ? price : price > baseFee ? price - baseFee : 0n;
    reward += tip * r.gasUsed;
    if (r.status === 'reverted') failed++;
  }
  return { reward: priced ? reward : null, burnt, failed };
}

/** Percent of gasUsed versus the gas target (gasLimit / 2). */
export function gasTargetDelta(gasUsed: bigint, gasLimit: bigint): number | null {
  const target = gasLimit / 2n;
  if (target === 0n) return null;
  return (Number(gasUsed - target) / Number(target)) * 100;
}

export function decodeExtraData(hex: `0x${string}`): { text: string | null; hex: `0x${string}` } {
  const digits = hex.slice(2);
  if (digits.length === 0 || digits.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(digits)) return { text: null, hex };
  const bytes = new Uint8Array(digits.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(digits.slice(i * 2, i * 2 + 2), 16);
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: text.trim() === '' || /\p{C}/u.test(text) ? null : text, hex };
  } catch {
    return { text: null, hex };
  }
}

export function confirmations(blockNumber: bigint, latest: bigint | null): number | null {
  if (latest === null || latest < blockNumber) return null;
  return Number(latest - blockNumber + 1n);
}
