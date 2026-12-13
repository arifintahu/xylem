import type { ReactNode } from 'react';

interface DetailRowProps {
  label: string;
  hint?: string;
  children: ReactNode;
}

export const DetailRow = ({ label, hint, children }: DetailRowProps) => (
  <div className="grid grid-cols-1 sm:grid-cols-[14rem_1fr] gap-1 sm:gap-4 px-4 sm:px-6 py-3 border-b border-gray-100 dark:border-gray-800 last:border-b-0">
    <dt className="text-sm text-gray-500 dark:text-gray-400" title={hint}>
      {label}
    </dt>
    <dd className="text-sm text-gray-900 dark:text-gray-100 break-words min-w-0">{children}</dd>
  </div>
);
