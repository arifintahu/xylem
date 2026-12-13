import { Link } from 'react-router-dom';
import { formatGwei } from 'viem';
import type { CallDecoding } from '../../decode/call';
import type { TxView } from '../../lib/txView';
import { txFees } from '../../lib/fees';
import type { CallFrame } from '../../trace/callTree';
import { internalTransfers } from '../../trace/callTree';
import { AddressLabel } from '../../components/AddressLabel';
import { DetailRow } from '../../components/detail/DetailRow';
import { EthAmount } from '../../components/detail/EthAmount';
import { RelativeTime } from '../../components/detail/RelativeTime';
import { DecodedCallView } from '../../components/detail/DecodedCallView';
import { RevertReason, StatusIcon } from './TxSummary';
import { txTypeLabel } from './format';
import type { RevertInfo } from './revertText';

const DASH = '\u2014';
const ARROW = '\u2192';

interface TxOverviewProps {
  view: TxView;
  symbol: string;
  decoding: CallDecoding;
  revert: RevertInfo | null;
  /** Call tree root; null when unavailable (pending, unsupported, loading or failed). */
  root: CallFrame | null;
  confirmations: number | null;
  /** "Mount your build output\u2026" hint, or null. */
  hint: string | null;
}

const gwei = (wei: bigint) => `${formatGwei(wei)} Gwei`;
const int = (n: bigint) => n.toLocaleString('en-US');

const STATUS_LABEL = { pending: 'Pending', success: 'Success', reverted: 'Reverted' } as const;

export const TxOverview = ({ view, symbol, decoding, revert, root, confirmations, hint }: TxOverviewProps) => {
  const fees = view.gasUsed === null ? null : txFees({ ...view, gasUsed: view.gasUsed });
  const transfers = root ? internalTransfers(root) : [];
  const pending = view.blockNumber === null;

  return (
    <dl>
      <DetailRow label="Status">
        <span className="inline-flex items-start gap-2">
          <span className="mt-0.5">
            <StatusIcon state={view.state} decorative />
          </span>
          <span>
            {STATUS_LABEL[view.state]}
            {revert && (
              <>
                {' \u00b7 '}
                <RevertReason revert={revert} />
              </>
            )}
          </span>
        </span>
      </DetailRow>

      <DetailRow label="Block">
        {view.blockNumber === null ? (
          'Pending'
        ) : (
          <>
            <Link to={`/block/${view.blockNumber}`} className="text-primary hover:underline font-mono">
              {view.blockNumber.toString()}
            </Link>
            {' \u00b7 '}
            {confirmations === null ? DASH : `${int(BigInt(confirmations))} confirmation${confirmations === 1 ? '' : 's'}`}
          </>
        )}
      </DetailRow>

      <DetailRow label="Timestamp">
        {view.timestamp !== null ? <RelativeTime timestamp={view.timestamp} /> : pending ? 'Pending' : DASH}
      </DetailRow>

      <DetailRow label="From">
        <AddressLabel address={view.from} />
      </DetailRow>

      <DetailRow label="To">
        {view.to ? (
          <AddressLabel address={view.to} />
        ) : (
          <span className="inline-flex flex-wrap items-center gap-1">
            Contract creation
            {view.createdContract && (
              <>
                : <AddressLabel address={view.createdContract} />
              </>
            )}
          </span>
        )}
      </DetailRow>

      <DetailRow label="Value">
        <EthAmount wei={view.value} symbol={symbol} />
      </DetailRow>

      {transfers.length > 0 && (
        <DetailRow label="Internal transfers" hint="Value moved by internal calls that did not revert">
          <ul className="space-y-1">
            {transfers.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-1">
                <AddressLabel address={f.from} copy={false} />
                <span aria-hidden="true">{ARROW}</span>
                <span className="sr-only">to</span>
                {f.to ? <AddressLabel address={f.to} copy={false} /> : DASH}:
                <EthAmount wei={f.value} symbol={symbol} />
              </li>
            ))}
          </ul>
        </DetailRow>
      )}

      <DetailRow label="Transaction fee">
        {fees ? <EthAmount wei={fees.fee} symbol={symbol} /> : DASH}
        {fees && view.type === 'eip4844' && (
          <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">(excludes blob fee)</span>
        )}
      </DetailRow>

      <DetailRow label="Gas price">
        {fees ? (
          <span className="font-mono">
            {gwei(fees.gasPrice)}
            {fees.baseFee !== null && fees.priorityFee !== null && (
              <span className="text-gray-500 dark:text-gray-400">
                {' '}
                (base {gwei(fees.baseFee)} + priority {gwei(fees.priorityFee)})
              </span>
            )}
          </span>
        ) : view.gasPrice !== null ? (
          <span className="font-mono">{gwei(view.gasPrice)}</span>
        ) : (
          DASH
        )}
      </DetailRow>

      <DetailRow label="Gas">
        <span className="font-mono">
          {view.gasUsed === null ? DASH : int(view.gasUsed)} used of {int(view.gasLimit)} limit (
          {fees?.gasUsedPct == null ? DASH : `${fees.gasUsedPct}%`})
        </span>
      </DetailRow>

      {!(fees && fees.burnt === null) && (
        <DetailRow label="Burnt fee" hint={'Base fee \u00d7 gas used'}>
          {fees?.burnt != null ? <EthAmount wei={fees.burnt} symbol={symbol} /> : DASH}
        </DetailRow>
      )}

      <DetailRow label={'Type \u00b7 Nonce \u00b7 Position'}>
        <span className="font-mono">
          {txTypeLabel(view.type)} {'\u00b7'} {view.nonce} {'\u00b7'} {view.transactionIndex ?? DASH}
        </span>
      </DetailRow>

      <DetailRow label="Input data">
        <DecodedCallView decoding={decoding} input={view.input} />
        {hint && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
      </DetailRow>
    </dl>
  );
};
