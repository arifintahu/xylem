import { useEffect, useState } from 'react';
import { relativeTime } from '../../lib/relativeTime';

export const RelativeTime = ({ timestamp }: { timestamp: bigint }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(id);
  }, []);
  const absolute = new Date(Number(timestamp) * 1000).toLocaleString();
  return (
    <time dateTime={new Date(Number(timestamp) * 1000).toISOString()}>
      {relativeTime(timestamp, now)} <span className="text-gray-500 dark:text-gray-400">({absolute})</span>
    </time>
  );
};
