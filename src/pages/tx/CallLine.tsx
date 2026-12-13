import type { DecodedArg } from '../../decode/value';
import { Compact } from '../../components/detail/DecodedCallView';

interface CallLineProps {
  /** Contract name prefix ("Vault"), or null for a bare function name. */
  contract: string | null;
  name: string;
  args: DecodedArg[];
}

/** One-line call text: `Vault.borrow(asset: 0x\u2026, amount: 2000)`. */
export const CallLine = ({ contract, name, args }: CallLineProps) => (
  <span className="font-mono break-all">
    {contract ? `${contract}.` : ''}
    {name}(
    {args.map((a, i) => (
      <span key={i}>
        {i > 0 && ', '}
        {a.name || `arg${i}`}: <Compact value={a.value} />
      </span>
    ))}
    )
  </span>
);
