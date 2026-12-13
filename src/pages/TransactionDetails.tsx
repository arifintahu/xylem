import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { useTransactionDetails } from '../hooks/useTransactionDetails';
import { useCallTree, useRawTx, useRevertReplay, useStateDiff } from '../hooks/useTxExtras';
import { useNetworkStore } from '../store/networkStore';
import { useArtifactStore, useResolution } from '../store/artifactStore';
import { useBlockStore } from '../store/blockStore';
import { getAppConfig } from '../config/runtime';
import { CopyToClipboard } from '../components/CopyToClipboard';
import { ErrorPanel } from '../components/ErrorPanel';
import { BackButton } from '../components/BackButton';
import { Tabs } from '../components/detail/Tabs';
import { decodeCall } from '../decode/call';
import { confirmations } from '../lib/fees';
import type { TxView } from '../lib/txView';
import { countInternalCalls, findRevertFrame } from '../trace/callTree';
import { abiOf, contractNameOf } from './tx/format';
import { pickRevertAbi, revertInfo } from './tx/revertText';
import { TxSummary } from './tx/TxSummary';
import { TxOverview } from './tx/TxOverview';
import { TxLogsTab } from './tx/TxLogsTab';
import { TxInternalCallsTab } from './tx/TxInternalCallsTab';
import { TxStateTab } from './tx/TxStateTab';
import { TxRawTab } from './tx/TxRawTab';

const ARTIFACTS_HINT = 'Mount your build output at /artifacts to show contract names.';

const TxBody = ({ view }: { view: TxView }) => {
  const [tab, setTab] = useState('overview');
  const mined = view.blockNumber !== null;
  const symbol = useNetworkStore().getActiveNetwork().currency.symbol;
  const registry = useArtifactStore((s) => s.registry);
  const artifactsStatus = useArtifactStore((s) => s.status);
  const latest = useBlockStore((s) => s.currentBlock?.number ?? null);

  const callTree = useCallTree(view.hash, mined);
  const stateDiff = useStateDiff(view.hash, view.feeRecipient ?? undefined, mined);
  const rawTx = useRawTx(view.hash, mined, tab === 'raw');
  const traceSupported = callTree.data?.supported;
  const replay = useRevertReplay(view, view.state === 'reverted' && traceSupported === false);

  const root = callTree.data?.root ?? null;
  const toResolution = useResolution(view.to);
  const revertFrameResolution = useResolution(root ? findRevertFrame(root)?.to : null);

  const rootAbi = abiOf(toResolution);
  const contractName = contractNameOf(toResolution);
  const decoding = decodeCall(view.input, view.to ? rootAbi : null, contractName, registry);
  const revertData = root ? root.output : (replay.data ?? null);
  const revert = revertInfo({
    state: view.state,
    root,
    traceSupported,
    replayData: replay.data,
    abi: pickRevertAbi(revertData, rootAbi, abiOf(revertFrameResolution)),
    registry,
    loading: callTree.isLoading || replay.isLoading,
  });
  const hint = artifactsStatus === 'unavailable' && getAppConfig().source === 'runtime' ? ARTIFACTS_HINT : null;

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'logs', label: 'Logs', count: view.logs.length },
    { id: 'calls', label: 'Internal calls', count: root ? countInternalCalls(root) : undefined },
    { id: 'state', label: 'State', count: stateDiff.data?.supported ? stateDiff.data.changes.length : undefined },
    { id: 'raw', label: 'Raw' },
  ];

  return (
    <>
      <TxSummary view={view} decoding={decoding} contractName={contractName} revert={revert} symbol={symbol} />
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden">
        <Tabs tabs={tabs} active={tab} onChange={setTab} aria-label="Transaction sections">
          {tab === 'overview' && (
            <TxOverview
              view={view}
              symbol={symbol}
              decoding={decoding}
              revert={revert}
              root={root}
              confirmations={view.blockNumber === null ? null : confirmations(view.blockNumber, latest)}
              hint={hint}
            />
          )}
          {tab === 'logs' && <TxLogsTab logs={view.logs} registry={registry} pending={!mined} />}
          {tab === 'calls' && (
            <TxInternalCallsTab
              mined={mined}
              data={callTree.data}
              error={callTree.error}
              onRetry={() => void callTree.refetch()}
              registry={registry}
              symbol={symbol}
            />
          )}
          {tab === 'state' && (
            <TxStateTab
              mined={mined}
              data={stateDiff.data}
              error={stateDiff.error}
              onRetry={() => void stateDiff.refetch()}
              feeRecipient={view.feeRecipient}
              symbol={symbol}
            />
          )}
          {tab === 'raw' && <TxRawTab data={rawTx.data} error={rawTx.error} onRetry={() => void rawTx.refetch()} />}
        </Tabs>
      </div>
    </>
  );
};

export const TransactionDetails = () => {
  const { txHash } = useParams();
  const { data: tx, isLoading, error, refetch } = useTransactionDetails(txHash);
  const activeNetwork = useNetworkStore().getActiveNetwork();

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

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-wrap items-center gap-4">
        <BackButton />
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2 min-w-0">
          <FileText className="w-6 h-6 text-primary shrink-0" aria-hidden="true" />
          Transaction
          <span className="font-mono text-base text-gray-500 dark:text-gray-400 truncate" title={tx.hash}>
            {`${tx.hash.slice(0, 6)}\u2026${tx.hash.slice(-4)}`}
          </span>
        </h1>
        <CopyToClipboard text={tx.hash} />
      </div>
      <TxBody key={tx.hash} view={tx} />
    </div>
  );
};
