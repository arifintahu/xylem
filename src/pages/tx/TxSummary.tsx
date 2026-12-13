import { CheckCircle, Clock, XCircle } from 'lucide-react';
import type { CallDecoding } from '../../decode/call';
import type { TxView } from '../../lib/txView';
import { AddressLabel } from '../../components/AddressLabel';
import { EthAmount } from '../../components/detail/EthAmount';
import { CallLine } from './CallLine';
import { REPLAY_CAVEAT, type RevertInfo } from './revertText';

const STATUS = {
  pending: { label: 'Pending', cls: 'text-yellow-700 dark:text-yellow-400', Icon: Clock },
  success: { label: 'Success', cls: 'text-green-700 dark:text-green-400', Icon: CheckCircle },
  reverted: { label: 'Reverted', cls: 'text-red-700 dark:text-red-400', Icon: XCircle },
} as const;

/** `decorative` hides the icon from assistive tech when a text label follows it. */
export const StatusIcon = ({ state, decorative = false }: { state: TxView['state']; decorative?: boolean }) => {
  const { label, cls, Icon } = STATUS[state];
  const className = `w-4 h-4 shrink-0 ${cls}`;
  return decorative ? <Icon className={className} aria-hidden="true" /> : <Icon className={className} aria-label={label} role="img" />;
};

/** Revert reason line with the replay caveat when it came from an eth_call replay. */
export const RevertReason = ({ revert }: { revert: RevertInfo }) => (
  <>
    <span className="font-mono break-all">{revert.text}</span>
    {revert.source === 'replay' && (
      <span className="block text-xs text-gray-500 dark:text-gray-400">({REPLAY_CAVEAT})</span>
    )}
  </>
);

interface TxSummaryProps {
  view: TxView;
  decoding: CallDecoding;
  contractName: string | null;
  revert: RevertInfo | null;
  symbol: string;
}

const Action = ({ view, decoding, contractName, symbol }: Omit<TxSummaryProps, 'revert'>) => {
  if (!view.to) {
    return (
      <span>
        Contract creation
        {view.createdContract && (
          <>
            {' '}
            at <AddressLabel address={view.createdContract} />
          </>
        )}
      </span>
    );
  }
  if (decoding.status === 'decoded') {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <CallLine contract={contractName} name={decoding.name} args={decoding.args} />
        {decoding.source === 'selector' && (
          <span className="rounded bg-amber-100 dark:bg-amber-900/40 px-1.5 text-xs text-amber-700 dark:text-amber-300">
            matched by selector
          </span>
        )}
      </span>
    );
  }
  if (decoding.status === 'empty') {
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        Transfer <EthAmount wei={view.value} symbol={symbol} /> to <AddressLabel address={view.to} />
      </span>
    );
  }
  const selector = decoding.selector;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      Call to <AddressLabel address={view.to} />
      {selector && <span className="font-mono">(method {selector})</span>}
    </span>
  );
};

export const TxSummary = ({ view, decoding, contractName, revert, symbol }: TxSummaryProps) => (
  <section
    aria-labelledby="tx-action-heading"
    className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 p-4 sm:p-6 space-y-2"
  >
    <h2 id="tx-action-heading" className="text-sm font-medium text-gray-500 dark:text-gray-400">
      Transaction action
    </h2>
    <div className="flex items-start gap-2 text-sm text-gray-900 dark:text-gray-100 min-w-0">
      <span className="mt-0.5">
        <StatusIcon state={view.state} />
      </span>
      <div className="min-w-0 space-y-1">
        <Action view={view} decoding={decoding} contractName={contractName} symbol={symbol} />
        {revert && (
          <div className="text-red-700 dark:text-red-400">
            {revert.decoding && ['custom', 'error-string', 'panic'].includes(revert.decoding.kind) && 'reverted with '}
            <RevertReason revert={revert} />
          </div>
        )}
      </div>
    </div>
  </section>
);
