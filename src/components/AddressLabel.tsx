import { Link } from 'react-router-dom';
import { CopyToClipboard } from './CopyToClipboard';
import { useResolution } from '../store/artifactStore';
import { displayName } from '../lib/displayName';

interface AddressLabelProps {
  address: `0x${string}`;
  /** Render plain text instead of a link to the address page. */
  link?: boolean;
  /** Skip the copy button (dense lists). */
  copy?: boolean;
  /** Truncate unresolved addresses to this many characters plus an ellipsis. */
  truncate?: number;
}

export const AddressLabel = ({ address, link = true, copy = true, truncate }: AddressLabelProps) => {
  const resolution = useResolution(address);
  const { text, note } = displayName(address, resolution);
  const shown = truncate && text === address ? `${address.slice(0, truncate)}...` : text;
  const title = note ? `${address} (${note})` : address;
  const label = note ? `${text} (${note}), ${address}` : text === address ? address : `${text}, ${address}`;

  return (
    <span className="inline-flex items-center gap-1 max-w-full">
      {link ? (
        <Link to={`/address/${address}`} title={title} aria-label={label} className="text-primary hover:underline truncate">
          {shown}
        </Link>
      ) : (
        <span title={title} className="truncate">
          {shown}
        </span>
      )}
      {note && <span className="text-xs text-amber-600 dark:text-amber-400 whitespace-nowrap">unverified</span>}
      {copy && <CopyToClipboard text={address} />}
    </span>
  );
};
