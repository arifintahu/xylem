import { useParams, Link } from 'react-router-dom';
import { useTransactionDetails } from '../hooks/useTransactionDetails';
import { formatEther, formatGwei } from 'viem';
import type { ReactNode } from 'react';
import { CheckCircle, XCircle, Clock, Code, Terminal, FileText } from 'lucide-react';
import { useNetworkStore } from '../store/networkStore';
import { CopyToClipboard } from '../components/CopyToClipboard';
import { ErrorPanel } from '../components/ErrorPanel';
import { BackButton } from '../components/BackButton';
import { AddressLabel } from '../components/AddressLabel';
import { useArtifactStore } from '../store/artifactStore';
import { getAppConfig } from '../config/runtime';
import type { TxState } from '../lib/txView';

const BADGE: Record<TxState, { label: string; cls: string; Icon: typeof Clock }> = {
  pending: { label: 'Pending', cls: 'bg-yellow-100 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400', Icon: Clock },
  success: { label: 'Success', cls: 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-400', Icon: CheckCircle },
  reverted: { label: 'Reverted', cls: 'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400', Icon: XCircle },
};

export const TransactionDetails = () => {
  const { txHash } = useParams();
  const { data: tx, isLoading, error, refetch } = useTransactionDetails(txHash);

  const { getActiveNetwork } = useNetworkStore();
  const activeNetwork = getActiveNetwork();
  const artifactsStatus = useArtifactStore((s) => s.status);

  if (isLoading) return <div className="p-8 flex justify-center"><div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full"></div></div>;
  if (error) return <ErrorPanel title="Could not load transaction" error={error} onRetry={() => void refetch()} />;
  if (!tx) {
    return (
      <div className="space-y-6">
        <BackButton />
        <div className="p-8 text-gray-500 dark:text-gray-400">
          No transaction with this hash on {activeNetwork.name}. On a local chain this usually means the chain was restarted.
        </div>
      </div>
    );
  }

  const { label, cls, Icon } = BADGE[tx.state];

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center space-x-4 mb-6">
        <BackButton />
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <FileText className="w-6 h-6 text-primary" />
          Transaction Details
        </h1>
      </div>

      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden transition-colors">
        <div className="p-6 grid grid-cols-1 gap-6">
           <div className="flex items-center space-x-2">
              <span className={`flex items-center space-x-1 px-3 py-1 rounded-full text-sm font-medium ${cls}`}>
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="text-gray-400 dark:text-gray-500 text-sm font-mono">{tx.hash}</span>
                <CopyToClipboard text={tx.hash} />
              </div>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
             {tx.blockNumber !== null ? (
               <DetailItem label="Block" value={tx.blockNumber.toString()} link={`/block/${tx.blockNumber}`} />
             ) : (
               <DetailItem label="Block" value="—" />
             )}
             <DetailItem
               label="Timestamp"
               value={tx.timestamp !== null ? new Date(Number(tx.timestamp) * 1000).toLocaleString() : '—'}
             />
             <DetailItem label="From" value={<AddressLabel address={tx.from} />} />
             {tx.to ? (
               <DetailItem label="To" value={<AddressLabel address={tx.to} />} />
             ) : (
               <DetailItem
                 label="To"
                 value={
                   tx.createdContract ? (
                     <>Contract creation: <AddressLabel address={tx.createdContract} /></>
                   ) : (
                     'Contract creation'
                   )
                 }
               />
             )}
             <DetailItem label="Value" value={`${formatEther(tx.value)} ${activeNetwork.currency.symbol}`} />
             <DetailItem label="Gas Price" value={tx.effectiveGasPrice !== null ? `${formatGwei(tx.effectiveGasPrice)} Gwei` : '—'} />
             <DetailItem
               label="Gas Used"
               value={tx.gasUsed !== null ? `${tx.gasUsed.toString()} (${((Number(tx.gasUsed) / Number(tx.gasLimit)) * 100).toFixed(2)}%)` : '—'}
             />
             <DetailItem label="Nonce" value={tx.nonce.toString()} />
           </div>
        </div>
      </div>

      {/* Input Data */}
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden transition-colors">
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 flex items-center gap-2 transition-colors">
          <Code className="w-4 h-4 text-gray-500 dark:text-gray-400" />
          <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">Input Data</h2>
        </div>
        <div className="p-4 bg-gray-50 dark:bg-gray-800 font-mono text-xs text-gray-600 dark:text-gray-300 break-all max-h-60 overflow-y-auto transition-colors">
          {tx.input}
        </div>
        {artifactsStatus === 'unavailable' && getAppConfig().source === 'runtime' && (
          <p className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400 border-t border-gray-100 dark:border-gray-800">
            Mount your build output at /artifacts to show contract names.
          </p>
        )}
      </div>

      {/* Logs */}
      {tx.logs.length > 0 && (
        <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden transition-colors">
          <div className="p-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 flex items-center gap-2 transition-colors">
            <Terminal className="w-4 h-4 text-gray-500 dark:text-gray-400" />
            <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">Event Logs ({tx.logs.length})</h2>
          </div>
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {tx.logs.map((log, index) => (
              <div key={index} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
                <div className="flex items-center space-x-2 mb-2">
                  <span className="bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded text-xs font-bold">{index}</span>
                  <span className="text-sm font-mono"><AddressLabel address={log.address} /></span>
                </div>
                <div className="space-y-2">
                  <div className="flex space-x-2">
                    <span className="text-xs text-gray-400 dark:text-gray-500 w-12 uppercase">Topics</span>
                    <div className="flex flex-col space-y-1">
                      {log.topics.map((topic, i) => (
                        <span key={i} className="text-xs font-mono text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 px-1 rounded">{topic}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex space-x-2">
                    <span className="text-xs text-gray-400 dark:text-gray-500 w-12 uppercase">Data</span>
                    <span className="text-xs font-mono text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 px-1 rounded break-all">{log.data}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface DetailItemProps {
  label: string;
  value: ReactNode;
  link?: string;
  copyValue?: string;
}

const DetailItem = ({ label, value, link, copyValue }: DetailItemProps) => (
  <div className="flex flex-col space-y-1">
    <span className="text-gray-500 dark:text-gray-400 text-xs font-medium uppercase tracking-wider transition-colors">{label}</span>
    <div className="flex items-center gap-2 font-mono text-sm text-gray-900 dark:text-gray-100 break-all bg-gray-50 dark:bg-gray-800 p-2 rounded border border-gray-100 dark:border-gray-700 transition-colors">
      <div className="flex-1 truncate">
        {link ? (
          <Link to={link} className="text-primary hover:underline">{value}</Link>
        ) : (
          value
        )}
      </div>
      {copyValue && <CopyToClipboard text={copyValue} />}
    </div>
  </div>
);
