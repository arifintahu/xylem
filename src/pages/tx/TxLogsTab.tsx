import { useState } from 'react';
import type { Log } from 'viem';
import type { Registry } from '../../artifacts/types';
import { decodeLog } from '../../decode/event';
import { useResolution } from '../../store/artifactStore';
import { AddressLabel } from '../../components/AddressLabel';
import { DecodedArgs } from '../../components/detail/DecodedArgs';
import { CallLine } from './CallLine';
import { abiOf } from './format';

const RawLog = ({ log }: { log: Log }) => (
  <dl className="space-y-1 text-xs font-mono">
    {log.topics.map((t, i) => (
      <div key={i} className="flex gap-2 min-w-0">
        <dt className="text-gray-500 dark:text-gray-400 shrink-0">topic{i}</dt>
        <dd className="break-all select-all">{t}</dd>
      </div>
    ))}
    <div className="flex gap-2 min-w-0">
      <dt className="text-gray-500 dark:text-gray-400 shrink-0">data</dt>
      <dd className="break-all select-all">{log.data}</dd>
    </div>
  </dl>
);

const LogCard = ({ log, index, registry }: { log: Log; index: number; registry: Registry | null }) => {
  const resolution = useResolution(log.address);
  const decoding = decodeLog(log, abiOf(resolution), registry);
  const [raw, setRaw] = useState(false);

  return (
    <li className="p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-xs font-bold">{log.logIndex ?? index}</span>
        <AddressLabel address={log.address} />
      </div>
      {raw || decoding.status === 'raw' ? (
        <RawLog log={log} />
      ) : decoding.status === 'ambiguous' ? (
        <div className="text-sm space-y-1">
          <p>Several events match topic0:</p>
          <ul className="font-mono break-all list-disc ml-5">
            {decoding.candidates.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <RawLog log={log} />
        </div>
      ) : (
        <div className="text-sm space-y-2">
          <div title={decoding.signature}>
            <CallLine contract={null} name={decoding.name} args={decoding.args} />
            {decoding.source === 'selector' && (
              <span className="ml-2 rounded bg-amber-100 dark:bg-amber-900/40 px-1.5 text-xs text-amber-700 dark:text-amber-300">
                matched by topic
              </span>
            )}
          </div>
          <DecodedArgs args={decoding.args} />
        </div>
      )}
      {decoding.status !== 'raw' && (
        <button
          type="button"
          aria-pressed={raw}
          onClick={() => setRaw(!raw)}
          className="text-xs rounded border border-gray-200 dark:border-gray-700 px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-800"
        >
          Raw log
        </button>
      )}
    </li>
  );
};

export const TxLogsTab = ({ logs, registry, pending }: { logs: Log[]; registry: Registry | null; pending: boolean }) => {
  if (logs.length === 0) {
    return (
      <p className="p-6 text-sm text-gray-500 dark:text-gray-400">
        {pending ? 'Logs appear once the transaction is mined.' : 'This transaction emitted no logs.'}
      </p>
    );
  }
  return (
    <ol className="divide-y divide-gray-100 dark:divide-gray-800">
      {logs.map((log, i) => (
        <LogCard key={`${log.logIndex ?? i}`} log={log} index={i} registry={registry} />
      ))}
    </ol>
  );
};
