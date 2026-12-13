import { useState } from 'react';
import type { DecodedArg, DecodedValue } from '../../decode/value';
import { AddressLabel } from '../AddressLabel';

const Collapsible = ({ summary, children }: { summary: string; children: React.ReactNode }) => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-primary hover:underline">
        {open ? 'Hide' : 'Show'} {summary}
      </button>
      {open && children}
    </div>
  );
};

const ValueView = ({ value, depth }: { value: DecodedValue; depth: number }) => {
  switch (value.kind) {
    case 'address':
      return <AddressLabel address={value.value} />;
    case 'int':
      return <span className="font-mono">{value.value.toString()}</span>;
    case 'bool':
      return <span className="font-mono">{String(value.value)}</span>;
    case 'string':
      return <span className="font-mono break-all">{JSON.stringify(value.value)}</span>;
    case 'bytes':
      return <span title={value.value} className="font-mono break-all select-all">{value.value}</span>;
    case 'array': {
      const body = (
        <ol className="ml-4 border-l border-gray-200 dark:border-gray-700 pl-3 space-y-1">
          {value.items.map((item, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-gray-500 dark:text-gray-400">{i}</span>
              <ValueView value={item} depth={depth + 1} />
            </li>
          ))}
        </ol>
      );
      return depth >= 2 ? <Collapsible summary={`${value.type} (${value.items.length})`}>{body}</Collapsible> : body;
    }
    case 'tuple':
      return depth >= 2 ? (
        <Collapsible summary={value.type}>
          <ArgList args={value.fields} depth={depth + 1} />
        </Collapsible>
      ) : (
        <ArgList args={value.fields} depth={depth + 1} />
      );
  }
};

const ArgList = ({ args, depth }: { args: DecodedArg[]; depth: number }) => (
  <ul className="space-y-1 ml-0 min-w-0">
    {args.map((arg, i) => (
      <li key={i} className="flex flex-wrap items-baseline gap-x-2 min-w-0">
        <span className="text-gray-500 dark:text-gray-400">
          {arg.name || `arg${i}`} <span className="text-xs">({arg.type})</span>
        </span>
        {arg.indexed && (
          <span className="rounded bg-gray-100 dark:bg-gray-800 px-1.5 text-xs text-gray-600 dark:text-gray-300">indexed</span>
        )}
        <span className="min-w-0 flex-1">
          <ValueView value={arg.value} depth={depth} />
        </span>
      </li>
    ))}
  </ul>
);

export const DecodedArgs = ({ args }: { args: DecodedArg[] }) =>
  args.length === 0 ? <span className="text-gray-500 dark:text-gray-400">No arguments</span> : <ArgList args={args} depth={0} />;
