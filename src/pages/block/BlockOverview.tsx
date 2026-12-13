import { Link } from 'react-router-dom';
import { formatGwei, type TransactionReceipt } from 'viem';
import { blockFees, decodeExtraData, gasTargetDelta } from '../../lib/fees';
import { AddressLabel } from '../../components/AddressLabel';
import { CopyToClipboard } from '../../components/CopyToClipboard';
import { DetailRow } from '../../components/detail/DetailRow';
import { EthAmount } from '../../components/detail/EthAmount';
import { LARGE_BLOCK_NOTE } from './BlockTxTable';
import { targetDeltaText, transactionsText } from './format';

const DASH = '\u2014';
const int = (n: bigint) => n.toLocaleString('en-US');

export interface OverviewBlock {
  number: bigint;
  hash: `0x${string}`;
  parentHash: `0x${string}`;
  miner: `0x${string}`;
  size: bigint;
  gasUsed: bigint;
  gasLimit: bigint;
  baseFeePerGas?: bigint | null;
  extraData: `0x${string}`;
  withdrawals?: readonly unknown[];
  blobGasUsed?: bigint;
  excessBlobGas?: bigint;
  transactions: readonly unknown[];
}

interface BlockOverviewProps {
  block: OverviewBlock;
  /** Null while loading, on error or when skipped. */
  receipts: TransactionReceipt[] | null;
  /** Internal call count; null when unknown, unsupported or skipped. */
  internalCalls: number | null;
  /** Per-transaction details were skipped (block above the cap). */
  skipped: boolean;
  symbol: string;
}

const GasUsed = ({ used, limit }: { used: bigint; limit: bigint }) => {
  const pct = limit === 0n ? 0 : Number((used * 10000n) / limit) / 100;
  const bar = Math.min(Math.max(pct, 0), 100);
  const delta = targetDeltaText(gasTargetDelta(used, limit));
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-mono">
        {int(used)} / {int(limit)} ({pct.toFixed(2)}%)
      </span>
      <span
        role="progressbar"
        aria-label="Gas used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={bar}
        className="inline-block w-24 h-1.5 rounded bg-gray-200 dark:bg-gray-700 overflow-hidden"
      >
        <span className="block h-full bg-primary" style={{ width: `${bar}%` }} />
      </span>
      <span className="text-gray-500 dark:text-gray-400">{delta ?? DASH}</span>
    </span>
  );
};

const HashValue = ({ hash, link }: { hash: `0x${string}`; link?: string }) => (
  <span className="inline-flex items-center gap-1 max-w-full">
    {link ? (
      <Link to={link} className="font-mono text-primary hover:underline break-all">
        {hash}
      </Link>
    ) : (
      <span className="font-mono break-all">{hash}</span>
    )}
    <CopyToClipboard text={hash} />
  </span>
);

export const BlockOverview = ({ block, receipts, internalCalls, skipped, symbol }: BlockOverviewProps) => {
  const fees = blockFees(block, receipts);
  const extra = decodeExtraData(block.extraData);

  return (
    <dl>
      <DetailRow label="Transactions">
        {transactionsText(block.transactions.length, fees.failed, internalCalls)}
        {skipped && <span className="block text-xs text-gray-500 dark:text-gray-400">{LARGE_BLOCK_NOTE}</span>}
      </DetailRow>

      <DetailRow label="Fee recipient">
        <AddressLabel address={block.miner} />
      </DetailRow>

      <DetailRow label="Block reward" hint="Sum of priority fees paid to the fee recipient">
        {fees.reward === null ? (
          DASH
        ) : (
          <>
            <EthAmount wei={fees.reward} symbol={symbol} />{' '}
            <span className="text-gray-500 dark:text-gray-400">(priority fees; burnt fees shown below)</span>
          </>
        )}
      </DetailRow>

      <DetailRow label="Size">{`${int(block.size)} bytes`}</DetailRow>

      <DetailRow label="Gas used">
        <GasUsed used={block.gasUsed} limit={block.gasLimit} />
      </DetailRow>

      {block.baseFeePerGas != null && (
        <DetailRow label="Base fee">
          <span className="font-mono">{formatGwei(block.baseFeePerGas)} Gwei</span>
        </DetailRow>
      )}

      {fees.burnt !== null && (
        <DetailRow label="Burnt fees">
          <EthAmount wei={fees.burnt} symbol={symbol} />
        </DetailRow>
      )}

      <DetailRow label="Extra data">
        <span className="font-mono break-all">
          {extra.text !== null ? `${JSON.stringify(extra.text)} (hex ${extra.hex})` : extra.hex}
        </span>
      </DetailRow>

      {block.withdrawals !== undefined && <DetailRow label="Withdrawals">{block.withdrawals.length}</DetailRow>}

      {block.blobGasUsed !== undefined && (
        <DetailRow label="Blob gas">
          <span className="font-mono">
            {int(block.blobGasUsed)} used
            {block.excessBlobGas !== undefined && ` \u00b7 ${int(block.excessBlobGas)} excess`}
          </span>
        </DetailRow>
      )}

      <DetailRow label="Hash">
        <HashValue hash={block.hash} />
      </DetailRow>

      <DetailRow label="Parent hash">
        <HashValue hash={block.parentHash} link={block.number > 0n ? `/block/${block.number - 1n}` : undefined} />
      </DetailRow>
    </dl>
  );
};
