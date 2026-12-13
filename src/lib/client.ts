import { createPublicClient, http, type PublicClient } from 'viem';
import type { Network } from '../config/network';

const clients = new Map<string, PublicClient>();

export function getHttpClient(network: Network): PublicClient {
  let client = clients.get(network.rpcUrl);
  if (!client) {
    client = createPublicClient({ transport: http(network.rpcUrl) }) as PublicClient;
    clients.set(network.rpcUrl, client);
  }
  return client;
}
