import { useMemo } from 'react';
import { WagmiProvider } from 'wagmi';
import { QueryClientProvider } from '@tanstack/react-query';
import { createWagmiConfig } from './config/wagmi';
import { getAppConfig } from './config/runtime';
import { queryClient } from './lib/queryClient';
import type { ReactNode } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  const config = useMemo(() => createWagmiConfig(getAppConfig().networks), []);
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    </WagmiProvider>
  );
}
