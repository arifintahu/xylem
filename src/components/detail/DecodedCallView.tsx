import { useState } from 'react';
import type { CallDecoding } from '../../decode/call';
import type { DecodedValue } from '../../decode/value';
import { AddressLabel } from '../AddressLabel';
import { DecodedArgs } from './DecodedArgs';

const shorten = (v: string) => (v.length > 20 ? `${v.slice(0, 20)}\u2026` : v);

export const Compact = ({ value }: { value: DecodedValue }) => {
  switch (value.kind) {
    case 'address':
      return <AddressLabel address={value.value} copy={false} />;
    case 'int':
      return <>{value.value.toString()}</>;
    case 'bool':
      return <>{String(value.value)}</>;
    case 'string':
      return <span title={value.value}>{shorten(JSON.stringify(value.value))}</span>;
    case 'bytes':
      return <span title={value.value}>{shorten(value.value)}</span>;
    case 'array':
      return <>{`[\u2026${value.items.length}]`}</>;
    case 'tuple':
      return <>{'{\u2026}'}</>;
  }
};

type Decoded = Extract<CallDecoding, { status: 'decoded' }>;

const Call = ({ call }: { call: Decoded }) => (
  <div className="space-y-2">
    <div className="font-mono break-all">
      {call.name}(
      {call.args.map((a, i) => (
        <span key={i}>
          {i > 0 && ', '}
          {a.name || a.type}: <Compact value={a.value} />
        </span>
      ))}
      )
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
          <p>
            <span className="font-mono">{decoding.selector}</span>: not in {decoding.contractName || 'this contract'}&apos;s ABI
          </p>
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
        Raw input
      </button>
    </div>
  );
};
