import { useBlockStore } from '../store/blockStore';
import { STATUS_PILL } from '../lib/streamStatus';

const TONE = {
  live: 'text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 border-green-100 dark:border-green-900/30',
  connecting: 'text-yellow-700 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 border-yellow-100 dark:border-yellow-900/30',
  down: 'text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-900/30',
};
const DOT = { live: 'bg-green-500 animate-pulse', connecting: 'bg-yellow-500', down: 'bg-red-500' };

export const FeedBadge = () => {
  const status = useBlockStore((s) => s.status);
  const pill = STATUS_PILL[status];
  const tone = pill.live ? 'live' : status === 'connecting' ? 'connecting' : 'down';
  return (
    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full border flex items-center gap-1 ${TONE[tone]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${DOT[tone]}`}></span>
      {pill.text}
    </span>
  );
};
