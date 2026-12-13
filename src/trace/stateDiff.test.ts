import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeStateDiff } from './stateDiff';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(`test/fixtures/rpc/${name}-prestate-diff.json`, 'utf8'));

const ZERO = '0x0000000000000000000000000000000000000000';
const VAULT = '0xe7f1725e7734ce288f8367e1bb143e90bb3f0512';
const SLOT = '0x' + '11'.repeat(32);
const ZERO32 = '0x' + '00'.repeat(32);

describe('normalizeStateDiff', () => {
  it('borrow: sender balance and nonce change, fee recipient last', () => {
    const d = normalizeStateDiff(fixture('anvil-borrow'), ZERO);
    expect(d[0]).toMatchObject({
      address: '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266',
      nonce: { before: 4, after: 5 },
    });
    expect(d[0].balance!.delta < 0n).toBe(true);
    expect(d.at(-1)!.address).toBe(ZERO);
  });

  it('deposit: Vault balance +1 ETH and a storage slot written', () => {
    const d = normalizeStateDiff(fixture('anvil-deposit'), ZERO);
    const vault = d.find((a) => a.address === VAULT)!;
    expect(vault.balance!.delta).toBe(10n ** 18n);
    expect(vault.storage.length).toBeGreaterThanOrEqual(1);
    expect(vault.storage[0].before).toBe(ZERO32);
    expect(vault.code).toBeNull();
    const sender = d.find((a) => a.address.startsWith('0xf39f'))!;
    expect(sender.nonce).toEqual({ before: 2, after: 3 });
  });

  it('Hardhat and Anvil deposit diffs agree on the Vault change', () => {
    const a = normalizeStateDiff(fixture('anvil-deposit'), ZERO).find((x) => x.address === VAULT);
    const h = normalizeStateDiff(
      fixture('hardhat-deposit'),
      '0xc014ba5ec014ba5ec014ba5ec014ba5ec014ba5e',
    ).find((x) => x.address === VAULT);
    expect(h!.balance).toEqual(a!.balance);
    expect(h!.storage).toEqual(a!.storage);
  });

  it('moves the Hardhat fee recipient last', () => {
    const d = normalizeStateDiff(
      fixture('hardhat-borrow'),
      '0xC014BA5EC014ba5ec014ba5ec014ba5ec014ba5e',
    );
    expect(d.at(-1)!.address).toBe('0xc014ba5ec014ba5ec014ba5ec014ba5ec014ba5e');
  });

  it('treats a slot removed from post as zeroed', () => {
    const before = '0x' + '00'.repeat(31) + '05';
    const d = normalizeStateDiff({
      pre: { '0xAA00000000000000000000000000000000000001': { storage: { [SLOT]: before } } },
      post: { '0xaa00000000000000000000000000000000000001': { balance: '0x1' } },
    });
    expect(d).toHaveLength(1);
    expect(d[0].storage).toEqual([{ slot: SLOT, before, after: ZERO32 }]);
    expect(d[0].balance).toEqual({ before: 0n, after: 1n, delta: 1n });
  });

  it('reports code deployment by byte length', () => {
    const d = normalizeStateDiff({
      pre: {},
      post: { '0xaa00000000000000000000000000000000000002': { code: '0x6080', nonce: 1 } },
    });
    expect(d[0].code).toEqual({ before: 0, after: 2 });
    expect(d[0].nonce).toEqual({ before: 0, after: 1 });
  });

  it('drops accounts with no change and tolerates garbage', () => {
    expect(
      normalizeStateDiff({
        pre: { '0xaa00000000000000000000000000000000000003': { balance: '0x5', nonce: 1 } },
        post: { '0xaa00000000000000000000000000000000000003': { balance: '0x5' } },
      }),
    ).toEqual([]);
    expect(normalizeStateDiff(null)).toEqual([]);
    expect(normalizeStateDiff('x')).toEqual([]);
    expect(normalizeStateDiff({ pre: 3, post: [] })).toEqual([]);
    const g = normalizeStateDiff({
      pre: {},
      post: { '0xaa00000000000000000000000000000000000004': { balance: 'zzz', nonce: 'bad' } },
    });
    expect(g).toEqual([]);
  });

  it('reports a pre-only account as deleted', () => {
    const dead = '0xaa00000000000000000000000000000000000010';
    const ben = '0xaa00000000000000000000000000000000000011';
    const d = normalizeStateDiff({
      pre: {
        [dead]: { balance: '0x29a2241af62c0000', nonce: 1, code: '0x6080', storage: { '0x1': '0x07' } },
        [ben]: { balance: '0x0' },
      },
      post: { [ben]: { balance: '0x29a2241af62c0000' } },
    });
    const c = d.find((x) => x.address === dead)!;
    expect(c.deleted).toBe(true);
    expect(c.balance).toEqual({ before: 3n * 10n ** 18n, after: 0n, delta: -3n * 10n ** 18n });
    expect(c.nonce).toEqual({ before: 1, after: 0 });
    expect(c.code).toEqual({ before: 2, after: 0 });
    expect(c.storage).toEqual([
      { slot: `0x${'00'.repeat(31)}01`, before: `0x${'00'.repeat(31)}07`, after: ZERO32 },
    ]);
    const b = d.find((x) => x.address === ben)!;
    expect(b.deleted).toBe(false);
    expect(b.balance!.delta).toBe(3n * 10n ** 18n);
  });

  it('skips unparseable values instead of inventing changes', () => {
    const a = '0xaa00000000000000000000000000000000000020';
    expect(
      normalizeStateDiff({
        pre: { [a]: { balance: '0x5', nonce: 4 } },
        post: { [a]: { balance: 'zzz', nonce: 'bad' } },
      }),
    ).toEqual([]);
  });

  it('ignores code case and absent-vs-0x, and matches padded slot keys', () => {
    const a = '0xaa00000000000000000000000000000000000030';
    const padded = `0x${'00'.repeat(31)}01`;
    expect(
      normalizeStateDiff({
        pre: { [a]: { code: '0xAB', storage: { '0x1': '0x2' } } },
        post: { [a]: { code: '0xab', storage: { [padded]: `0x${'00'.repeat(31)}02` } } },
      }),
    ).toEqual([]);
    expect(
      normalizeStateDiff({ pre: { [a]: { balance: '0x1' } }, post: { [a]: { balance: '0x1', code: '0x' } } }),
    ).toEqual([]);
  });
});
