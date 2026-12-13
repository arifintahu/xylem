import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Registry } from '../../artifacts/types';
import { decodeCall, decodeReturn } from '../../decode/call';
import { decodeRevert } from '../../decode/error';
import { useResolution } from '../../store/artifactStore';
import type { CallFrame } from '../../trace/callTree';
import { AddressLabel } from '../../components/AddressLabel';
import { DecodedArgs } from '../../components/detail/DecodedArgs';
import { EthAmount } from '../../components/detail/EthAmount';
import { ErrorPanel } from '../../components/ErrorPanel';
import { CallLine } from './CallLine';
import { abiOf, contractNameOf } from './format';
import { revertDecodingText } from './revertText';

const ARROW = '\u2192';

const hasFailure = (f: CallFrame): boolean => f.failed || f.calls.some(hasFailure);

interface NodeProps {
  frame: CallFrame;
  registry: Registry | null;
  symbol: string;
}

const CallInfo = ({ frame, registry }: Omit<NodeProps, 'symbol'>) => {
  const resolution = useResolution(frame.to);
  const abi = abiOf(resolution);
  const contract = contractNameOf(resolution);
  const decoding = decodeCall(frame.input, abi, contract, registry);
  const returned = decoding.status === 'decoded' && !frame.failed ? decodeReturn(frame.output, abi, decoding.name) : null;
  const [raw, setRaw] = useState(false);

  let call;
  if (decoding.status === 'decoded') call = <CallLine contract={contract} name={decoding.name} args={decoding.args} />;
  else if (decoding.status === 'not-in-abi') {
    call = (
      <div className="space-y-1">
        <p>
          <span className="font-mono">{decoding.selector}</span>: not in {decoding.contractName || 'this contract'}&apos;s ABI
        </p>
        {decoding.candidate && (
          <div>
            <p className="text-xs text-amber-700 dark:text-amber-300">matched by selector (other contract)</p>
            <CallLine contract={null} name={decoding.candidate.name} args={decoding.candidate.args} />
          </div>
        )}
      </div>
    );
  } else if (decoding.status === 'ambiguous') {
    call = (
      <div className="space-y-1">
        <p>
          Several functions match <span className="font-mono">{decoding.selector}</span>:
        </p>
        <ul className="font-mono break-all list-disc ml-5">
          {decoding.candidates.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <p className="font-mono text-xs break-all select-all">{frame.input}</p>
      </div>
    );
  } else if (decoding.status === 'empty') call = null;
  else call = <span className="font-mono">{decoding.selector ?? frame.input}</span>;

  return (
    <div className="space-y-1">
      {call && <div>{call}</div>}
      {decoding.status === 'decoded' && decoding.source === 'selector' && (
        <span className="rounded bg-amber-100 dark:bg-amber-900/40 px-1.5 text-xs text-amber-700 dark:text-amber-300">
          matched by selector
        </span>
      )}
      {returned && returned.length > 0 && (
        <div className="flex gap-2 text-xs">
          <span className="text-gray-500 dark:text-gray-400 shrink-0">returned</span>
          <DecodedArgs args={returned} />
        </div>
      )}
      {!returned && !frame.failed && frame.output !== '0x' && (
        <div className="text-xs font-mono break-all">
          <span className="text-gray-500 dark:text-gray-400 font-sans">returned </span>
          {frame.output}
        </div>
      )}
      <button
        type="button"
        aria-pressed={raw}
        onClick={() => setRaw(!raw)}
        className="text-xs rounded border border-gray-200 dark:border-gray-700 px-2 py-0.5 hover:bg-gray-50 dark:hover:bg-gray-800"
      >
        Raw
      </button>
      {raw && (
        <dl className="text-xs font-mono space-y-1">
          <div>
            <dt className="text-gray-500 dark:text-gray-400">input</dt>
            <dd className="break-all select-all">{frame.input}</dd>
          </div>
          <div>
            <dt className="text-gray-500 dark:text-gray-400">output</dt>
            <dd className="break-all select-all">{frame.output}</dd>
          </div>
        </dl>
      )}
    </div>
  );
};

/** The node error, plus the decoded revert data when the frame returned any. */
const FailedLine = ({ frame, registry }: Omit<NodeProps, 'symbol'>) => {
  const abi = abiOf(useResolution(frame.to));
  const reason = frame.output !== '0x' ? revertDecodingText(decodeRevert(frame.output, abi, registry)) : null;
  return (
    <div className="text-red-700 dark:text-red-400">
      <p className="font-medium">
        {'\u2717'} Failed: <span className="font-mono">{frame.error}</span>
      </p>
      {reason && <p className="font-mono text-xs break-all">{reason}</p>}
    </div>
  );
};

const CallNode = ({ frame, registry, symbol }: NodeProps) => {
  const [open, setOpen] = useState(frame.depth === 0 || hasFailure(frame));
  const isCreate = frame.type === 'CREATE' || frame.type === 'CREATE2';

  return (
    <li className="space-y-2">
      <div
        className={`rounded-lg border p-3 text-sm space-y-1 ${
          frame.failed
            ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-900/10'
            : 'border-gray-100 dark:border-gray-800'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {frame.calls.length > 0 ? (
            <button
              type="button"
              aria-expanded={open}
              aria-label={open ? 'Collapse sub-calls' : 'Expand sub-calls'}
              onClick={() => setOpen(!open)}
              className="text-gray-500 hover:text-gray-900 dark:hover:text-gray-100"
            >
              {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          ) : (
            <span className="w-4" aria-hidden="true" />
          )}
          <span className="rounded bg-gray-100 dark:bg-gray-800 px-1.5 text-xs font-mono">{frame.type}</span>
          <AddressLabel address={frame.from} copy={false} />
          <span aria-hidden="true">{ARROW}</span>
          <span className="sr-only">to</span>
          {frame.to ? (
            <>
              {isCreate && <span className="text-xs text-gray-500 dark:text-gray-400">created</span>}
              <AddressLabel address={frame.to} copy={false} />
            </>
          ) : (
            <span className="text-gray-500 dark:text-gray-400">no address</span>
          )}
          {frame.value > 0n && (
            <span className="inline-flex items-center gap-1">
              <EthAmount wei={frame.value} symbol={symbol} />
              {frame.rolledBack && (
                <span className="rounded bg-red-100 dark:bg-red-900/40 px-1.5 text-xs text-red-700 dark:text-red-300">reverted</span>
              )}
            </span>
          )}
          <span className="text-xs text-gray-500 dark:text-gray-400 font-mono">gas used {frame.gasUsed.toLocaleString('en-US')}</span>
        </div>
        {frame.failed && <FailedLine frame={frame} registry={registry} />}
        {!isCreate && <CallInfo frame={frame} registry={registry} />}
      </div>
      {open && frame.calls.length > 0 && (
        <ul className="ml-4 sm:ml-6 pl-3 border-l border-gray-200 dark:border-gray-700 space-y-2">
          {frame.calls.map((c) => (
            <CallNode key={c.id} frame={c} registry={registry} symbol={symbol} />
          ))}
        </ul>
      )}
    </li>
  );
};

interface TxInternalCallsTabProps {
  mined: boolean;
  data: { supported: boolean; root: CallFrame | null } | undefined;
  error: unknown;
  onRetry: () => void;
  registry: Registry | null;
  symbol: string;
}

const Note = ({ children }: { children: string }) => <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{children}</p>;

export const TxInternalCallsTab = ({ mined, data, error, onRetry, registry, symbol }: TxInternalCallsTabProps) => {
  if (!mined) return <Note>The call tree is available once the transaction is mined.</Note>;
  if (error) return <div className="p-4"><ErrorPanel title="Could not load the call tree" error={error} onRetry={onRetry} /></div>;
  if (!data) return <Note>{'Loading call tree\u2026'}</Note>;
  if (!data.supported) return <Note>This node does not support call tracing</Note>;
  if (!data.root) return <Note>The node returned no call tree for this transaction.</Note>;
  return (
    <ul className="p-4 space-y-2">
      <CallNode frame={data.root} registry={registry} symbol={symbol} />
    </ul>
  );
};
