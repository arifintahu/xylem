import { ErrorPanel } from '../../components/ErrorPanel';

interface TxRawTabProps {
  data: { tx: unknown; receipt: unknown } | undefined;
  error: unknown;
  onRetry: () => void;
}

const Block = ({ title, value }: { title: string; value: unknown }) => (
  <section className="space-y-2">
    <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</h3>
    <pre className="font-mono text-xs whitespace-pre-wrap break-all bg-gray-50 dark:bg-gray-950 rounded-lg p-3 max-h-[32rem] overflow-auto select-all">
      {JSON.stringify(value, null, 2)}
    </pre>
  </section>
);

export const TxRawTab = ({ data, error, onRetry }: TxRawTabProps) => {
  if (error) return <div className="p-4"><ErrorPanel title="Could not load the raw transaction" error={error} onRetry={onRetry} /></div>;
  if (!data) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{'Loading\u2026'}</p>;
  return (
    <div className="p-4 space-y-4">
      <Block title="Transaction (eth_getTransactionByHash)" value={data.tx} />
      <Block title="Receipt (eth_getTransactionReceipt)" value={data.receipt} />
    </div>
  );
};
