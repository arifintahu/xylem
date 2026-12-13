/** `seconds` is a block timestamp (unix seconds); `nowMs` is Date.now(). */
export function relativeTime(seconds: bigint, nowMs: number): string {
  const diff = Math.floor(nowMs / 1000) - Number(seconds);
  if (diff < 5) return 'just now';
  if (diff < 60) return `${diff} s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return `${Math.floor(diff / 86400)} d ago`;
}
