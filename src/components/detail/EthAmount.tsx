import { formatEth } from '../../lib/formatEth';

interface EthAmountProps {
  wei: bigint;
  symbol: string;
}

export const EthAmount = ({ wei, symbol }: EthAmountProps) => (
  <span title={`${wei.toString()} wei`} className="font-mono">
    {formatEth(wei)} {symbol}
  </span>
);
