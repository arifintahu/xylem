import { describe, it, expect } from 'vitest';
import { pickActiveNetworkId, useNetworkStore } from './networkStore';
import type { Network } from '../config/network';

const nets = [{ id: 'local', chainId: 31337 }, { id: 'base', chainId: 8453 }] as Network[];

describe('pickActiveNetworkId', () => {
  it('prefers ?chain', () => expect(pickActiveNetworkId(nets, 'local', '8453')).toEqual({ id: 'base' }));
  it('errors on unknown ?chain', () => expect(pickActiveNetworkId(nets, 'local', '999')).toEqual({ error: 'unknown-chain', chainParam: '999' }));
  it('errors on non-numeric ?chain', () => expect(pickActiveNetworkId(nets, 'local', 'abc')).toEqual({ error: 'unknown-chain', chainParam: 'abc' }));
  it('keeps a persisted id that still exists', () => expect(pickActiveNetworkId(nets, 'base', null)).toEqual({ id: 'base' }));
  it('drops a persisted id that is gone (1.x storage)', () => expect(pickActiveNetworkId(nets, 'afrochain-testnet', null)).toEqual({ id: 'local' }));
  it('uses the first network when nothing is persisted', () => expect(pickActiveNetworkId(nets, undefined, null)).toEqual({ id: 'local' }));
});

describe('network store chain error', () => {
  const reset = (activeNetworkId: string) =>
    useNetworkStore.setState({ networks: [], activeNetworkId, chainError: null });

  it('keeps the persisted id on an unknown ?chain', () => {
    reset('base');
    useNetworkStore.getState().init(nets, '999');
    const s = useNetworkStore.getState();
    expect(s.chainError).toBe('999');
    expect(s.activeNetworkId).toBe('base');
  });
  it('falls back to the first network when the persisted id is gone', () => {
    reset('gone');
    useNetworkStore.getState().init(nets, '999');
    expect(useNetworkStore.getState().activeNetworkId).toBe('local');
  });
  it('setActiveNetwork clears the error', () => {
    reset('base');
    useNetworkStore.getState().init(nets, '999');
    useNetworkStore.getState().setActiveNetwork('local');
    const s = useNetworkStore.getState();
    expect(s.chainError).toBeNull();
    expect(s.activeNetworkId).toBe('local');
  });
});
