const WEI = 10n ** 18n;

/** Wei as an ETH decimal string: trailing zeros trimmed, up to 18 decimals. */
export function formatEth(wei: bigint): string {
  const negative = wei < 0n;
  const abs = negative ? -wei : wei;
  const whole = abs / WEI;
  const fraction = (abs % WEI).toString().padStart(18, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}
