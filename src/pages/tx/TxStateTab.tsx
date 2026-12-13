import type { AccountChange } from '../../trace/stateDiff';
import { AddressLabel } from '../../components/AddressLabel';
import { EthAmount } from '../../components/detail/EthAmount';
import { ErrorPanel } from '../../components/ErrorPanel';

const ARROW = '\u2192';

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-1 sm:gap-4 py-1">
    <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
    <dd className="min-w-0 break-all">{children}</dd>
  </div>
);

const Badge = ({ children, tone }: { children: string; tone: 'gray' | 'red' }) => (
  <span
    className={`rounded px-1.5 text-xs ${
      tone === 'red'
        ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
    }`}
  >
    {children}
  </span>
);

const ChangeCard = ({ change, isFeeRecipient, symbol }: { change: AccountChange; isFeeRecipient: boolean; symbol: string }) => {
  const { balance, nonce, code, storage } = change;
  return (
    <li className="p-4 space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <AddressLabel address={change.address} />
        {isFeeRecipient && <Badge tone="gray">Fee recipient</Badge>}
        {change.deleted && <Badge tone="red">Deleted</Badge>}
      </div>
      <dl>
        {balance && (
          <Row label="Balance">
            <span className="inline-flex flex-wrap items-center gap-1">
              <EthAmount wei={balance.before} symbol={symbol} />
              <span aria-hidden="true">{ARROW}</span>
              <span className="sr-only">to</span>
              <EthAmount wei={balance.after} symbol={symbol} />
              <span className={balance.delta < 0n ? 'text-red-700 dark:text-red-400' : 'text-green-700 dark:text-green-400'}>
                ({balance.delta > 0n ? '+' : ''}
                <EthAmount wei={balance.delta} symbol={symbol} />)
              </span>
            </span>
          </Row>
        )}
        {nonce && (
          <Row label="Nonce">
            <span className="font-mono">
              {nonce.before} {ARROW} {nonce.after}
            </span>
          </Row>
        )}
        {code && (
          <Row label="Code">
            <span className="font-mono">
              changed: {code.before.toLocaleString('en-US')} {ARROW} {code.after.toLocaleString('en-US')} bytes
            </span>
          </Row>
        )}
        {storage.length > 0 && (
          <Row label="Storage">
            <ul className="space-y-2 font-mono text-xs">
              {storage.map((s) => (
                <li key={s.slot}>
                  <div className="text-gray-500 dark:text-gray-400">slot {s.slot}</div>
                  <div>{s.before}</div>
                  <div>
                    <span aria-hidden="true">{ARROW} </span>
                    <span className="sr-only">to </span>
                    {s.after}
                  </div>
                </li>
              ))}
            </ul>
          </Row>
        )}
      </dl>
    </li>
  );
};

interface TxStateTabProps {
  mined: boolean;
  data: { supported: boolean; changes: AccountChange[] } | undefined;
  error: unknown;
  onRetry: () => void;
  feeRecipient: `0x${string}` | null;
  symbol: string;
}

const Note = ({ children }: { children: string }) => <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{children}</p>;

export const TxStateTab = ({ mined, data, error, onRetry, feeRecipient, symbol }: TxStateTabProps) => {
  if (!mined) return <Note>State changes are available once the transaction is mined.</Note>;
  if (error) return <div className="p-4"><ErrorPanel title="Could not load state changes" error={error} onRetry={onRetry} /></div>;
  if (!data) return <Note>{'Loading state changes\u2026'}</Note>;
  if (!data.supported) return <Note>This node does not support state diffs</Note>;
  if (data.changes.length === 0) return <Note>No state changes.</Note>;
  const fee = feeRecipient?.toLowerCase();
  return (
    <ul className="divide-y divide-gray-100 dark:divide-gray-800">
      {data.changes.map((c) => (
        <ChangeCard key={c.address} change={c} isFeeRecipient={c.address === fee} symbol={symbol} />
      ))}
    </ul>
  );
};
