import { describe, expect, it } from 'vitest';
import { relativeTime } from './relativeTime';

const NOW = 1_000_000_000_000;
const ts = (agoSeconds: number) => BigInt(NOW / 1000 - agoSeconds);

describe('relativeTime', () => {
  it('says just now under 5 s and for future timestamps', () => {
    expect(relativeTime(ts(0), NOW)).toBe('just now');
    expect(relativeTime(ts(4), NOW)).toBe('just now');
    expect(relativeTime(ts(-30), NOW)).toBe('just now');
  });
  it('uses seconds below 60', () => {
    expect(relativeTime(ts(5), NOW)).toBe('5 s ago');
    expect(relativeTime(ts(59), NOW)).toBe('59 s ago');
  });
  it('uses minutes from 60 s to 3599 s', () => {
    expect(relativeTime(ts(60), NOW)).toBe('1 min ago');
    expect(relativeTime(ts(3599), NOW)).toBe('59 min ago');
  });
  it('uses hours from 3600 s to 86399 s', () => {
    expect(relativeTime(ts(3600), NOW)).toBe('1 h ago');
    expect(relativeTime(ts(86399), NOW)).toBe('23 h ago');
  });
  it('uses days from 86400 s', () => {
    expect(relativeTime(ts(86400), NOW)).toBe('1 d ago');
    expect(relativeTime(ts(86400 * 4 + 5), NOW)).toBe('4 d ago');
  });
});
