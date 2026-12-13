import type { Abi } from 'viem';
import type { Resolution } from '../../artifacts/types';

const TX_TYPES: Record<string, string> = {
  legacy: '0 (Legacy)',
  eip2930: '1 (EIP-2930)',
  eip1559: '2 (EIP-1559)',
  eip4844: '3 (EIP-4844)',
  eip7702: '4 (EIP-7702)',
};

/** viem's transaction type name as "<number> (<EIP>)"; unknown types as given. */
export function txTypeLabel(type: string): string {
  return TX_TYPES[type] ?? type;
}

/** ABI of a resolved contract or proxy (implementation ABI), else null. */
export function abiOf(r: Resolution | undefined): Abi | null {
  return r && (r.kind === 'contract' || r.kind === 'proxy') ? r.abi : null;
}

/** Contract name used in call text ("Vault.borrow"): the implementation's name for a proxy. */
export function contractNameOf(r: Resolution | undefined): string | null {
  if (!r) return null;
  if (r.kind === 'contract' || r.kind === 'label-only') return r.name;
  if (r.kind === 'proxy') return r.implementationName;
  return null;
}
