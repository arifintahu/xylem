import { describe, it, expect } from 'vitest';
import { parseConfig, envNetwork } from './network';

describe('parseConfig', () => {
  it('parses a network and derives the slug id', () => {
    const { networks } = parseConfig({ networks: [{ id: 31337, name: 'QuickLend Local', rpcUrl: 'http://localhost:8545' }] });
    expect(networks).toEqual([{ id: 'quicklend-local', chainId: 31337, name: 'QuickLend Local',
      rpcUrl: 'http://localhost:8545', wsUrl: '', currency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      blockExplorerBaseUrl: undefined }]);
  });
  it('reads artifacts.url', () => {
    expect(parseConfig({ networks: [], artifacts: { url: '/artifacts/' } }).artifactsUrl).toBe('/artifacts/');
  });
  it('drops invalid entries and tolerates garbage', () => {
    expect(parseConfig({ networks: [{ name: 'x' }, { id: 'abc', name: 'y', rpcUrl: 'z' }] }).networks).toEqual([]);
    expect(parseConfig(null).networks).toEqual([]);
    expect(parseConfig('<!doctype html>').networks).toEqual([]);
  });
});

describe('envNetwork', () => {
  it('needs chain id and rpc url', () => {
    expect(envNetwork({ VITE_CHAIN_ID: '1' })).toBeNull();
    expect(envNetwork({ VITE_CHAIN_ID: '1', VITE_CHAIN_NAME: 'Main Net', VITE_CHAIN_RPC_URL: 'http://r' })?.id).toBe('main-net');
  });
});
