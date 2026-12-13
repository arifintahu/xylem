/** Bounds in-flight tasks. A finishing task hands its slot straight to the next waiter,
 *  so the active count never exceeds `max`. */
export function createLimiter(max: number): <T>(fn: () => Promise<T>) => Promise<T> {
  let active = 0;
  const waiting: Array<() => void> = [];
  return async function limited<T>(task: () => Promise<T>): Promise<T> {
    if (active < max) active++;
    else await new Promise<void>((r) => waiting.push(r));
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

const shared = new Map<string, <T>(fn: () => Promise<T>) => Promise<T>>();

/** One limiter per key (an RPC URL), so concurrent callers share the same `max`. */
export function sharedLimiter(key: string, max: number): <T>(fn: () => Promise<T>) => Promise<T> {
  let limiter = shared.get(key);
  if (!limiter) {
    limiter = createLimiter(max);
    shared.set(key, limiter);
  }
  return limiter;
}
