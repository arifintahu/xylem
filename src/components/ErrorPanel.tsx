import { AlertTriangle } from 'lucide-react';

interface ErrorPanelProps {
  title: string;
  error: unknown;
  onRetry?: () => void;
}

const messageOf = (error: unknown): string => {
  if (error && typeof error === 'object') {
    const e = error as { shortMessage?: unknown; message?: unknown };
    if (typeof e.shortMessage === 'string') return e.shortMessage;
    if (typeof e.message === 'string') return e.message;
  }
  return String(error);
};

export const ErrorPanel = ({ title, error, onRetry }: ErrorPanelProps) => (
  <div
    role="alert"
    className="p-6 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/10 space-y-3"
  >
    <div className="flex items-center gap-2 text-red-700 dark:text-red-400 font-bold">
      <AlertTriangle className="w-5 h-5" aria-hidden="true" />
      <span>{title}</span>
    </div>
    <p className="text-sm text-red-700 dark:text-red-300 font-mono break-all">{messageOf(error)}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="px-3 py-1.5 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
      >
        Retry
      </button>
    )}
  </div>
);
