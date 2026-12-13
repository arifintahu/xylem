import { http, createConfig } from 'wagmi'
import { injected } from 'wagmi/connectors'
import { defineChain } from 'viem'
import type { Chain } from 'viem'
import type { Config } from 'wagmi'
import type { Network } from './network'

export function createWagmiConfig(networks: Network[]): Config {
  const chains = networks.map((network) =>
    defineChain({
      id: network.chainId,
      name: network.name,
      nativeCurrency: network.currency,
      rpcUrls: {
        default: { http: [network.rpcUrl] },
      },
      blockExplorers: {
        default: { name: 'Explorer', url: network.blockExplorerBaseUrl || '' },
      },
    })
  ) as unknown as readonly [Chain, ...Chain[]]

  return createConfig({
    chains,
    connectors: [injected()],
    transports: chains.reduce((transports, chain) => ({
      ...transports,
      [chain.id]: http(),
    }), {}),
  })
}
