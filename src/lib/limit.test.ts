import { describe, it, expect } from 'vitest';
import { createLimiter, sharedLimiter } from './limit';

describe('createLimiter', () => {
  it('never exceeds the max and runs everything', async () => {
    const limited = createLimiter(3);
    let active = 0;
    let peak = 0;
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        limited(async () => {
          active++;
          peak = Math.max(peak, active);
          await new Promise((r) => setTimeout(r, 2));
          active--;
          return i;
        }),
      ),
    );
    expect(peak).toBe(3);
    expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });
  it('releases the slot when a task throws', async () => {
    const limited = createLimiter(1);
    await expect(limited(async () => { throw new Error('x'); })).rejects.toThrow('x');
    await expect(limited(async () => 1)).resolves.toBe(1);
  });
});

describe('sharedLimiter', () => {
  it('returns one limiter per key, so two callers share the max', async () => {
    const a = sharedLimiter('http://test-shared:1', 2);
    const b = sharedLimiter('http://test-shared:1', 2);
    expect(a).toBe(b);
    expect(sharedLimiter('http://test-shared:2', 2)).not.toBe(a);
    let active = 0;
    let peak = 0;
    const task = async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
    };
    await Promise.all([...Array.from({ length: 5 }, () => a(task)), ...Array.from({ length: 5 }, () => b(task))]);
    expect(peak).toBe(2);
  });
});
