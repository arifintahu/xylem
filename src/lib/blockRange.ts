/** Block numbers for the initial list: the last `count` blocks up to `latest`, ascending, never below 0. */
export function initialBlockNumbers(latest: bigint, count = 10): bigint[] {
  const n = BigInt(count);
  const start = latest >= n - 1n ? latest - n + 1n : 0n;
  const out: bigint[] = [];
  for (let b = start; b <= latest; b++) out.push(b);
  return out;
}
