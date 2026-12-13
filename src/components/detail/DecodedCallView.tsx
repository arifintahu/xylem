import { useState } from 'react';
import type { CallDecoding } from '../../decode/call';
import { DecodedArgs } from './DecodedArgs';

type Decoded = Extract<CallDecoding, { status: 'decoded' }>;

const Call = ({ call }: { call: Decoded }) => (
  <div className="space-y-2">
    <div className="font-mono break-all">
      {call.name}({call.args.map((a) => a.name || a.type).join(', ')})
      {call.source === 'selector' && (
        <span className="ml-2 rounded bg-amber-100 dark:bg-amber-900/40 px-1.5 text-xs text-amber-700 dark:text-amber-300">
          matched by selector
        </span>
      )}
    </div>
    <DecodedArgs args={call.args} />
  </div>
);

const Decoding = ({ decoding }: { decoding: CallDecoding }) => {
  switch (decoding.status) {
    case 'decoded':
      return <Call call={decoding} />;
    case 'not-in-abi':
      return (
        <div className="space-y-2">
          <p>Not in {decoding.contractName || 'this contract'}&apos;s ABI</p>
          {decoding.candidate && (
            <div className="space-y-1">
              <p className="text-xs text-amber-700 dark:text-amber-300">matched by selector (other contract)</p>
              <Call call={decoding.candidate} />
            </div>
          )}
        </div>
      );
    case 'ambiguous':
      return (
        <div className="space-y-1">
          <p>Several functions match {decoding.selector}:</p>
          <ul className="font-mono break-all list-disc ml-5">
            {decoding.candidates.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      );
    case 'raw':
      return <span className="font-mono">{decoding.selector ?? 'No function selector'}</span>;
    case 'empty':
      return <span className="text-gray-500 dark:text-gray-400">No input data</span>;
  }
};

export const DecodedCallView = ({ decoding, input }: { decoding: CallDecoding; input: `0x${string}` }) => {
  const [raw, setRaw] = useState(false);
  return (
    <div className="space-y-2 min-w-0">
      {raw ? (
        <pre className="font-mono text-xs whitespace-pre-wrap break-all bg-gray-50 dark:bg-gray-950 rounded-lg p-3 max-h-64 overflow-auto select-all">
          {input}
        </pre>
      ) : (
        <Decoding decoding={decoding} />
      )}
      <button
        type="button"
        aria-pressed={raw}
        onClick={() => setRaw(!raw)}
        className="text-xs rounded border border-gray-200 dark:border-gray-700 px-2 py-1 hover:bg-gray-50 dark:hover:bg-gray-800"
      >
        {raw ? 'Show decoded' : 'Show raw'}
      </button>
    </div>
  );
};
