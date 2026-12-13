import { readFileSync } from 'node:fs';
import { RpcRequestError } from 'viem';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { classifyRpcError, clearCapabilities, getCapability, withCapability } from './capabilities';

const url = 'http://node-a';
const unsupported = () => Object.assign(new Error('x'), { code: -32004 });
const fixture = JSON.parse(
  readFileSync('test/fixtures/rpc/hardhat-borrow-parity-error.json', 'utf8'),
) as { code: number; message: string };

beforeEach(() => clearCapabilities());

describe('classifyRpcError', () => {
  it('treats -32004 and -32601 as unsupported', () => {
    expect(classifyRpcError(unsupported())).toBe('unsupported');
    expect(classifyRpcError({ cause: { code: -32601, message: 'Method not found' } })).toBe('unsupported');
  });
  it('treats a "not supported" message as unsupported', () =>
    expect(classifyRpcError(new Error('Method eth_getBlockReceipts is not supported'))).toBe('unsupported'));
  it('treats timeouts and 500s as transient', () => {
    expect(classifyRpcError(new Error('The request took too long to respond.'))).toBe('transient');
    expect(classifyRpcError({ status: 500 })).toBe('transient');
    expect(classifyRpcError(null)).toBe('transient');
  });
  it('treats missing transactions and blocks as transient', () => {
    expect(classifyRpcError(new Error('transaction not found'))).toBe('transient');
    expect(classifyRpcError(new Error('block not found'))).toBe('transient');
  });
  it('treats method-missing messages as unsupported', () => {
    expect(classifyRpcError(new Error('Method not found'))).toBe('unsupported');
    expect(
      classifyRpcError(new Error('the method debug_traceTransaction does not exist/is not available')),
    ).toBe('unsupported');
  });
  it('does not hang on a cyclic cause chain', () => {
    const a: { cause?: unknown } = {};
    a.cause = a;
    expect(classifyRpcError(a)).toBe('transient');
  });
  it('classifies the Hardhat error fixture as unsupported', () =>
    expect(classifyRpcError(fixture)).toBe('unsupported'));
  it('classifies a real viem RpcRequestError', () => {
    const e = new RpcRequestError({
      body: {},
      url: 'x',
      error: { code: -32004, message: 'Method eth_getBlockReceipts is not supported' },
    });
    expect(classifyRpcError(e)).toBe('unsupported');
    expect(classifyRpcError(new RpcRequestError({ body: {}, url: 'x', error: { code: -32000, message: 'boom' } }))).toBe(
      'transient',
    );
  });
});

describe('withCapability', () => {
  it('caches success', async () => {
    const primary = vi.fn().mockResolvedValue('ok');
    expect(await withCapability(url, 'blockReceipts', primary)).toBe('ok');
    expect(getCapability(url, 'blockReceipts')).toBe(true);
  });
  it('caches unsupported and uses the fallback next time without calling primary', async () => {
    const primary = vi.fn().mockRejectedValue(unsupported());
    const fallback = vi.fn().mockResolvedValue('fb');
    expect(await withCapability(url, 'traceBlock', primary, fallback)).toBe('fb');
    expect(await withCapability(url, 'traceBlock', primary, fallback)).toBe('fb');
    expect(primary).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledTimes(2);
    expect(getCapability(url, 'traceBlock')).toBe(false);
  });
  it('rejects when the fallback throws and keeps the capability false', async () => {
    const primary = vi.fn().mockRejectedValue(unsupported());
    const fallback = vi.fn().mockRejectedValue(new Error('fallback boom'));
    await expect(withCapability(url, 'traceBlock', primary, fallback)).rejects.toThrow('fallback boom');
    expect(getCapability(url, 'traceBlock')).toBe(false);
  });
  it('does not cache a transient failure', async () => {
    const primary = vi.fn().mockRejectedValueOnce(new Error('The request took too long to respond.')).mockResolvedValue('ok');
    await expect(withCapability(url, 'callTracer', primary)).rejects.toThrow('took too long');
    expect(getCapability(url, 'callTracer')).toBeUndefined();
    expect(await withCapability(url, 'callTracer', primary)).toBe('ok');
    expect(primary).toHaveBeenCalledTimes(2);
  });
  it('returns null when unsupported and no fallback', async () => {
    const primary = vi.fn().mockRejectedValue(unsupported());
    expect(await withCapability(url, 'prestateDiff', primary)).toBeNull();
    expect(await withCapability(url, 'prestateDiff', primary)).toBeNull();
    expect(primary).toHaveBeenCalledTimes(1);
  });
  it('is keyed by rpcUrl and cleared by clearCapabilities', async () => {
    await withCapability(url, 'blockReceipts', async () => 1);
    expect(getCapability('http://node-b', 'blockReceipts')).toBeUndefined();
    expect(getCapability(url, 'traceBlock')).toBeUndefined();
    clearCapabilities();
    expect(getCapability(url, 'blockReceipts')).toBeUndefined();
  });
  it('drops a write from a request that started before clearCapabilities', async () => {
    let resolveOk!: (v: string) => void;
    const pendingOk = withCapability(url, 'callTracer', () => new Promise<string>((r) => (resolveOk = r)));
    let rejectUnsupported!: (e: unknown) => void;
    const pendingNo = withCapability(url, 'traceBlock', () => new Promise<string>((_, r) => (rejectUnsupported = r)));
    clearCapabilities();
    resolveOk('ok');
    rejectUnsupported(unsupported());
    expect(await pendingOk).toBe('ok');
    expect(await pendingNo).toBeNull();
    expect(getCapability(url, 'callTracer')).toBeUndefined();
    expect(getCapability(url, 'traceBlock')).toBeUndefined();
  });
});
