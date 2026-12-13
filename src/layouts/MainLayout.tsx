import { useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { ResetNotice } from '../components/ResetNotice';
import { useBlockStream } from '../hooks/useBlockStream';
import { useNetworkStore } from '../store/networkStore';
import { useThemeStore } from '../store/themeStore';

export const MainLayout = () => {
  useBlockStream(); // Start the block stream globally
  
  const { getActiveNetwork, chainError, networks, setActiveNetwork } = useNetworkStore();
  const navigate = useNavigate();
  const activeNetwork = getActiveNetwork();
  const { theme } = useThemeStore();

  useEffect(() => {
    document.title = `Xylem - ${activeNetwork.name}`;
  }, [activeNetwork.name]);

  useEffect(() => {
    // Force sync DOM with state on mount and update
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 font-sans text-gray-900 dark:text-gray-100 selection:bg-green-100 dark:selection:bg-green-900 selection:text-green-900 dark:selection:text-green-100 transition-colors duration-200">
      <Header />
      <main className="container mx-auto px-4 py-8 max-w-7xl flex-1">
        <ResetNotice />
        {chainError !== null ? (
          <div role="alert" className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-6">
            <h1 className="text-lg font-semibold mb-2">Unknown chain</h1>
            <p>
              Chain <code className="font-mono">{chainError}</code> is not configured. Configured chains:{' '}
              {networks.map((n) => `${n.name} (${n.chainId})`).join(', ')}
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveNetwork(networks[0].id);
                navigate({ search: '' }, { replace: true });
              }}
              className="mt-4 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Continue with {networks[0].name}
            </button>
          </div>
        ) : (
          <Outlet />
        )}
      </main>
      <Footer />
    </div>
  );
};
