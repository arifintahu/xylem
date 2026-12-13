import { useParams, Link } from 'react-router-dom';
import { Box, ChevronLeft, ChevronRight } from 'lucide-react';
import { useBlockDetails } from '../hooks/useBlockDetails';
import { useBlockInternalCalls, useBlockReceipts } from '../hooks/useBlockExtras';
import { useNetworkStore } from '../store/networkStore';
import { useArtifactStore } from '../store/artifactStore';
import { useBlockStore } from '../store/blockStore';
import { ErrorPanel } from '../components/ErrorPanel';
import { BackButton } from '../components/BackButton';
import { RelativeTime } from '../components/detail/RelativeTime';
import { BlockOverview } from './block/BlockOverview';
import { BlockTxTable } from './block/BlockTxTable';

type LoadedBlock = NonNullable<ReturnType<typeof useBlockDetails>['data']>;

const navCls = 'inline-flex items-center justify-center w-8 h-8 rounded border border-gray-200 dark:border-gray-700';

const BlockNav = ({ number, head }: { number: bigint; head: bigint | null }) => {
  const atHead = head !== null && number >= head;
  return (
    <span className="inline-flex gap-1">
      {number > 0n && (
        <Link to={`/block/${number - 1n}`} aria-label="Previous block" className={`${navCls} hover:bg-gray-50 dark:hover:bg-gray-800`}>
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </Link>
      )}
      {atHead ? (
        <span role="link" aria-label="Next block" aria-disabled="true" className={`${navCls} opacity-40 cursor-not-allowed`}>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </span>
      ) : (
        <Link to={`/block/${number + 1n}`} aria-label="Next block" className={`${navCls} hover:bg-gray-50 dark:hover:bg-gray-800`}>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      )}
    </span>
  );
};

/** Small inline notice for a failed section query, with a Retry button. */
const SectionError = ({ text, onRetry }: { text: string; onRetry: () => void }) => (
  <p role="alert" className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm text-red-700 dark:text-red-400 border-b border-gray-100 dark:border-gray-800">
    {text}
    <button
      type="button"
      onClick={onRetry}
      className="text-xs rounded border border-gray-200 dark:border-gray-700 px-2 py-0.5 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
    >
      Retry
    </button>
  </p>
);

const BlockBody = ({ block }: { block: LoadedBlock }) => {
  const symbol = useNetworkStore().getActiveNetwork().currency.symbol;
  const registry = useArtifactStore((s) => s.registry);
  const head = useBlockStore((s) => s.currentBlock?.number ?? null);
  const receipts = useBlockReceipts(block);
  const internal = useBlockInternalCalls(block);
  const receiptList = receipts.data?.receipts ?? null;
  const internalCount = internal.data?.supported ? internal.data.count : null;

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-wrap items-center gap-4">
        <BackButton />
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <Box className="w-6 h-6 text-primary" aria-hidden="true" />
          Block #{block.number.toString()}
        </h1>
        <BlockNav number={block.number} head={head} />
        <span className="ml-auto text-sm text-gray-600 dark:text-gray-300">
          <RelativeTime timestamp={block.timestamp} />
        </span>
      </div>

      <section
        aria-label="Overview"
        className="bg-white dark:bg-gray-900 rounded-xl shadow-sm border border-gray-100 dark:border-gray-800 overflow-hidden"
      >
        {receipts.error && (
          <SectionError
            text="Could not load receipts; fees, reward and status are unavailable."
            onRetry={() => void receipts.refetch()}
          />
        )}
        {internal.error && (
          <SectionError text="Could not load the internal call count." onRetry={() => void internal.refetch()} />
        )}
        <BlockOverview
          block={block}
          receipts={receiptList}
          internalCalls={internalCount}
          skipped={!!receipts.data?.skipped}
          symbol={symbol}
        />
      </section>

      <BlockTxTable transactions={block.transactions} receipts={receiptList} registry={registry} symbol={symbol} />
    </div>
  );
};

export const BlockDetails = () => {
  const { blockNumber } = useParams();
  const { data: block, isLoading, error, refetch } = useBlockDetails(blockNumber);

  if (isLoading) return <div className="p-8 flex justify-center"><div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full"></div></div>;
  if (error) return <ErrorPanel title="Could not load block" error={error} onRetry={() => void refetch()} />;
  if (!block) return <div className="p-8 text-gray-500">Block not found</div>;

  return <BlockBody key={block.hash} block={block} />;
};
