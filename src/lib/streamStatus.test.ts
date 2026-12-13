import { describe, it, expect } from 'vitest';
import { nextStatus } from './streamStatus';

describe('nextStatus', () => {
  it('connects over ws', () => expect(nextStatus('connecting', { type: 'rpc-ok', via: 'ws' })).toBe('ws'));
  it('polls over http', () => expect(nextStatus('connecting', { type: 'rpc-ok', via: 'http' })).toBe('polling'));
  it('falls back to polling on ws error', () => expect(nextStatus('ws', { type: 'ws-error' })).toBe('polling'));
  it('falls back to polling on ws error while connecting', () => expect(nextStatus('connecting', { type: 'ws-error' })).toBe('polling'));
  it('goes disconnected when the rpc fails', () => expect(nextStatus('polling', { type: 'rpc-error' })).toBe('disconnected'));
  it('recovers from disconnected without reload', () => expect(nextStatus('disconnected', { type: 'rpc-ok', via: 'http' })).toBe('polling'));
  it('ws error while disconnected stays disconnected', () => expect(nextStatus('disconnected', { type: 'ws-error' })).toBe('disconnected'));
  it('ws error while polling stays polling', () => expect(nextStatus('polling', { type: 'ws-error' })).toBe('polling'));
});
