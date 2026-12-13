import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Loader2 } from 'lucide-react';
import { isAddress, isHex } from 'viem';
import { getHttpClient } from '../lib/client';
import { useNetworkStore } from '../store/networkStore';
import { useArtifactStore } from '../store/artifactStore';
import { findAddressByName } from '../lib/nameSearch';

export const GlobalSearch = () => {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [noMatch, setNoMatch] = useState(false);
  const navigate = useNavigate();
  const { getActiveNetwork } = useNetworkStore();

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setNoMatch(false);

    setIsSearching(true);
    try {
      if (isAddress(q)) {
        navigate(`/address/${q}`);
        setQuery('');
        return;
      }

      if (/^\d+$/.test(q)) {
        navigate(`/block/${q}`);
        setQuery('');
        return;
      }

      if (isHex(q) && q.length === 66) {
        const network = getActiveNetwork();
        const client = getHttpClient(network);
        
        try {
            const tx = await client.getTransaction({ hash: q });
            if (tx) {
                navigate(`/tx/${q}`);
                setQuery('');
                return;
            }
        } catch {
            // Ignore error
        }
        
        try {
            const block = await client.getBlock({ blockHash: q });
            if (block) {
                navigate(`/block/${block.number}`);
                setQuery('');
                return;
            }
        } catch {
            // Ignore
        }
        
        // Fallback to tx
        navigate(`/tx/${q}`);
        setQuery('');
        return;
      }

      const named = findAddressByName(q, useArtifactStore.getState().registry);
      if (named) {
        navigate(`/address/${named}`);
        setQuery('');
        return;
      }

      setNoMatch(true);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <form onSubmit={handleSearch} className="relative w-full max-w-md group">
      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
        {isSearching ? (
          <Loader2 className="w-4 h-4 text-primary animate-spin" />
        ) : (
          <Search className="w-4 h-4 text-gray-400 dark:text-gray-500 group-focus-within:text-primary transition-colors" />
        )}
      </div>
      <input
        type="text"
        aria-label="Search by transaction hash, block number, address or contract name"
        aria-invalid={noMatch}
        className="block w-full p-2 pl-10 pr-4 text-sm text-gray-900 dark:text-white border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-800 focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/30 focus:border-primary transition-all shadow-sm outline-none placeholder:text-gray-400 dark:placeholder:text-gray-500"
        placeholder="Search by Tx Hash, Block, or Address"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setNoMatch(false); }}
      />
      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
        <span className="text-xs text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-700 rounded px-1.5 py-0.5 hidden group-focus-within:block">Enter</span>
      </div>
      {noMatch && (
        <p role="status" className="absolute left-0 top-full mt-1 text-xs text-red-600 dark:text-red-400">
          Not a hash, block number, address or deployed contract name
        </p>
      )}
    </form>
  );
};
