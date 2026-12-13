import { Link } from 'react-router-dom';
import { CheckCircle, XCircle } from 'lucide-react';
import type { TransactionReceipt } from 'viem';
import type { Registry } from '../../artifacts/types';
import { useResolution } from '../../store/artifactStore';
import { txFees } from '../../lib/fees';
import { AddressLabel } from '../../components/AddressLabel';
import { EthAmount } from '../../components/detail/EthAmount';
import { abiOf, contractNameOf } from '../tx/format';
import { rowMethod } from './format';

const DASH = '\u2014';
const ARROW = '\u2192';
const short = (hex: string, head = 10) => `${hex.slice(0, head)}\u2026`;

export interface BlockTx {
  hash: `0x${string}`;
  from: `0x${string}`;
  to: `0x${string}` | null;
  input: `0x${string}`;
  value: bigint;
  gas: bigint;
}

interface BlockTxRowProps {
  tx: BlockTx;
  /** Undefined while receipts load or when they were skipped. */
  receipt: TransactionReceipt | undefined;
  /** False above the per-transaction cap: plain addresses, selector-index decoding only. */
  resolve: boolean;
  registry: Registry | null;
  symbol: string;
}

/** Address without resolution (no eth_getCode / storage reads). */
const PlainAddress = ({ address }: { address: `0x${string}` }) => (
  <Link to={`/address/${address}`} title={address} aria-label={address} className="text-primary hover:underline">
    {short(address)}
  </Link>
);

const Status = ({ receipt }: { receipt: TransactionReceipt | undefined }) => {
  if (!receipt) return <span aria-label="Status unknown">{DASH}</span>;
  const ok = receipt.status === 'success';
  const Icon = ok ? CheckCircle : XCircle;
  return (
    <span className="inline-flex">
      <Icon className={`w-4 h-4 ${ok ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`} aria-hidden="true" />
      <span className="sr-only">{ok ? 'Success' : 'Failed'}</span>
    </span>
  );
};

export const BlockTxRow = ({ tx, receipt, resolve, registry, symbol }: BlockTxRowProps) => {
  const resolution = useResolution(resolve ? tx.to : null);
  const method = resolve
    ? rowMethod(tx, abiOf(resolution), contractNameOf(resolution), registry)
    : rowMethod(tx, null, null, registry);
  const fees = receipt
    ? txFees({ gasUsed: receipt.gasUsed, gasLimit: tx.gas, effectiveGasPrice: receipt.effectiveGasPrice })
    : null;
  const addr = (address: `0x${string}`) =>
    resolve ? <AddressLabel address={address} copy={false} truncate={8} /> : <PlainAddress address={address} />;

  return (
    <tr className="hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
      <td className="px-4 py-3 font-mono">
        <Link to={`/tx/${tx.hash}`} title={tx.hash} className="text-primary hover:underline">
          {short(tx.hash, 12)}
        </Link>
      </td>
      <td className="px-4 py-3">
        <span className="inline-block max-w-[10rem] truncate rounded bg-gray-100 dark:bg-gray-800 px-2 py-0.5 font-mono text-xs" title={method}>
          {method}
        </span>
      </td>
      <td className="px-4 py-3 font-mono text-gray-600 dark:text-gray-300">
        <span className="inline-flex items-center gap-1 flex-wrap">
          {addr(tx.from)}
          <span aria-hidden="true">{ARROW}</span>
          <span className="sr-only">to</span>
          {tx.to ? addr(tx.to) :<span className="text-gray-500 dark:text-gray-400">Contract creation</span>}
        </span>
      </td>
      <td className="px-4 py-3 text-right">
        <EthAmount wei={tx.value} symbol={symbol} />
      </td>
      <td className="px-4 py-3 text-right">{fees ? <EthAmount wei={fees.fee} symbol={symbol} /> : DASH}</td>
      <td className="px-4 py-3 text-center">
        <Status receipt={receipt} />
      </td>
    </tr>
  );
};
