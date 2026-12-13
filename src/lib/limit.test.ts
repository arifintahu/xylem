import { describe, it, expect } from 'vitest';
import { createLimiter } from './limit';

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
