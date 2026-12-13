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
  type: string;
  transactionIndex: number | null;
  maxFeePerGas: bigint | null;
  maxPriorityFeePerGas: bigint | null;
  gasPrice: bigint | null;
  baseFeePerGas: bigint | null;
  /** The block's miner (coinbase); null while pending. */
  feeRecipient: `0x${string}` | null;
}

export function toTxView(
  tx: Transaction,
  receipt: TransactionReceipt | null,
  block: { timestamp: bigint; baseFeePerGas?: bigint | null; miner?: `0x${string}` | null } | null,
): TxView {
  return {
    state: receipt ? (receipt.status === 'success' ? 'success' : 'reverted') : 'pending',
    hash: tx.hash,
    from: tx.from,
    to: tx.to ?? null,
    createdContract: tx.to ? null : (receipt?.contractAddress ?? null),
    blockNumber: tx.blockNumber ?? null,
    timestamp: block?.timestamp ?? null,
    value: tx.value,
    nonce: tx.nonce,
    gasLimit: tx.gas,
    gasUsed: receipt?.gasUsed ?? null,
    effectiveGasPrice: receipt?.effectiveGasPrice ?? null,
    input: tx.input,
    logs: receipt?.logs ?? [],
    type: tx.type,
    transactionIndex: tx.transactionIndex ?? null,
    maxFeePerGas: ('maxFeePerGas' in tx ? tx.maxFeePerGas : null) ?? null,
    maxPriorityFeePerGas: ('maxPriorityFeePerGas' in tx ? tx.maxPriorityFeePerGas : null) ?? null,
    gasPrice: ('gasPrice' in tx ? tx.gasPrice : null) ?? null,
    baseFeePerGas: block?.baseFeePerGas ?? null,
    feeRecipient: block?.miner ?? null,
  };
}
