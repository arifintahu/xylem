import type { Network } from '../config/network';
import { getHttpClient } from '../lib/client';

/** Raw JSON-RPC call for methods viem has no typed action for; the node's result comes back untouched. */
export async function rawRequest<T = unknown>(network: Network, method: string, params: unknown[]): Promise<T> {
  const client = getHttpClient(network);
  const request = client.request as (args: { method: string; params: unknown[] }) => Promise<unknown>;
  return (await request({ method, params })) as T;
}
