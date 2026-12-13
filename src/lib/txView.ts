import type { Log, Transaction, TransactionReceipt } from 'viem';

export type TxState = 'pending' | 'success' | 'reverted';

export interface TxView {
  state: TxState;
  hash: `0x${string}`;
  from: `0x${string}`;
  to: `0x${string}` | null;
  createdContract: `0x${string}` | null;
  blockNumber: bigint | null;
  timestamp: bigint | null;
  value: bigint;
  nonce: number;
  gasLimit: bigint;
  gasUsed: bigint | null;
  effectiveGasPrice: bigint | null;
  input: `0x${string}`;
  logs: Log[];
}

export function toTxView(
  tx: Transaction,
  receipt: TransactionReceipt | null,
  timestamp: bigint | null,
): TxView {
  return {
    state: receipt ? (receipt.status === 'success' ? 'success' : 'reverted') : 'pending',
    hash: tx.hash,
    from: tx.from,
    to: tx.to ?? null,
    createdContract: tx.to ? null : (receipt?.contractAddress ?? null),
    blockNumber: tx.blockNumber ?? null,
    timestamp,
    value: tx.value,
    nonce: tx.nonce,
    gasLimit: tx.gas,
    gasUsed: receipt?.gasUsed ?? null,
    effectiveGasPrice: receipt?.effectiveGasPrice ?? null,
    input: tx.input,
    logs: receipt?.logs ?? [],
  };
}
