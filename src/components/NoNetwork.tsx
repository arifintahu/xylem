export const NoNetwork = () => (
  <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100 p-4">
    <div className="max-w-xl w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-8">
      <h1 className="text-2xl font-bold mb-4">No network configured</h1>
      <p className="mb-3">
        Xylem needs an RPC endpoint. Set these container environment variables:
      </p>
      <ul className="list-disc pl-6 mb-3 font-mono text-sm">
        <li>XYLEM_RPC_URL</li>
        <li>XYLEM_CHAIN_ID</li>
      </ul>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Alternatively, mount a <code className="font-mono">config.json</code> file at the web root.
      </p>
    </div>
  </div>
);
