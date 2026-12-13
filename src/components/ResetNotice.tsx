import { X } from 'lucide-react';
import { useBlockStore } from '../store/blockStore';

export const ResetNotice = () => {
  const visible = useBlockStore((s) => s.resetNoticeVisible);
  const dismiss = useBlockStore((s) => s.dismissResetNotice);

  if (!visible) return null;

  return (
    <div
      role="status"
      className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
    >
      <span>Chain was reset. Lists and cached pages were cleared.</span>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
