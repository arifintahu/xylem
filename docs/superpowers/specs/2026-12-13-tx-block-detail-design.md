# Transaction and block detail pages (Etherscan-style), in 2.0.0

Date: 2026-12-13
Status: approved 2026-12-13
Builds on: `2026-12-13-local-dev-explorer-design.md` (merged in PR #1). This document
replaces that spec's "Phase 2: transaction debugger" section and moves it into 2.0.0.

## Intent

After PR #1, a developer can open a tx or block from their local chain, but the pages
show raw fields: hex calldata, raw log topics, no fee, no reason for a revert, nothing
about what happened inside the call. The user compared them with Etherscan and asked for
pages that explain a transaction and a block the same way, using the data a local node
and the developer's own ABIs can provide.

2.0.0 has not been tagged yet, so this ships in 2.0.0 (user's decision).

## Goals

1. The tx page answers, top to bottom: did it succeed, and if not why; what was called;
   what it cost; what moved; what it emitted; what state it changed.
2. The block page answers: when, how full, what it paid and burnt, and what each
   transaction in it did (method, status, fee).
3. Everything works on Anvil and Hardhat 3, and degrades section by section on nodes
   without tracing.
4. Nothing ambiguous or unverified is shown as certain (same rule as the base spec).

## Non-goals

- USD prices, token prices, "Sponsored", private notes, sign-in features.
- Consensus, MEV, proposer, finality and withdrawals-per-validator detail.
- Etherscan's coloured "transaction actions" strip on the block page (a Method column
  replaces it).
- Token symbols, decimals scaling and token-transfer summaries (phase 3).
- Decoding storage slots to variable names (needs storage layouts; not in this work).
- Source-level debugging, step-through, opcode view.

## Anti-goals

- A page that breaks or blanks when one capability (trace, receipts-by-block, state
  diff, artifacts) is missing.
- Firing an unbounded number of RPC calls for a large block.
- Showing a decoded value picked from several candidate signatures.

## Constraints

- No backend. All calls come from the browser through `getHttpClient(network)`.
- Existing stack only (viem decoding: `decodeFunctionData`, `decodeEventLog`,
  `decodeErrorResult`; no new runtime dependency).
- Integer arguments are shown as raw integers; ETH amounts (value, fees, balances) are
  formatted as ETH with full precision available on hover.
- RPC capability evidence, probed 2026-12-13 (anvil 1.7.1, Hardhat 3.25.0):

| Method | Anvil | Hardhat 3 |
|---|---|---|
| `debug_traceTransaction` + `callTracer` | yes | yes |
| `debug_traceTransaction` + `prestateTracer` `{diffMode: true}` | yes | yes |
| `trace_transaction` | yes | no (-32004) |
| `eth_getBlockReceipts` | yes | no (-32004) |
| `debug_traceBlockByNumber` + `callTracer` | yes | no (-32004) |

## Approaches considered

**A. Per-page data hooks over a small capability layer (chosen).** One `capabilities`
module probes each method once per network per session and caches the answer. Page
hooks ask for "receipts for block N" or "call tree for tx H"; the capability layer picks
the block-level method when available and falls back to per-tx calls with the existing
8-concurrency limit. Decoding is pure functions over the registry from PR #1. Keeps
each section independent and testable from fixtures.

**B. One "explain transaction" call that fetches everything up front.** Simpler page
code, but one missing method blanks the whole page, and the block page would repeat it
per tx. Rejected (anti-goal 1).

**C. Port an existing explorer UI.** Out of character for this codebase (small, no
indexer) and drags in dependencies. Rejected.

## Transaction page

```
← Transaction 0x5022…631b                                    [copy]
┌ Transaction action ─────────────────────────────────────────────┐
│ ✗ Vault.borrow(asset: 0x…00a1, amount: 2000000000000000000)      │
│   reverted with Insufficient(required: 2e18*, actual: 1e18*)     │
└──────────────────────────────────────────────────────────────────┘
[ Overview ] [ Logs (0) ] [ Internal calls (1) ] [ State (3) ] [ Raw ]

Overview
  Status        ✗ Reverted · Insufficient(required, actual)
  Block         5 · 3 confirmations
  Timestamp     12 s ago (12/13/2026 3:52:00 PM)
  From          0xf39f…2266
  To            Vault 0xe7f1…0512
  Value         0 ETH
  Internal transfers  (value-carrying internal calls, if any)
  Transaction fee  0.0000243 ETH
  Gas price     0.770 Gwei (base 0.590 + priority 0.180)
  Gas           30,957 used of 300,000 limit (10.3%)
  Burnt fee     0.0000183 ETH
  Type · Nonce · Position   2 (EIP-1559) · 4 · 0
  Input data    decoded call (toggle: raw hex)
```

(* raw integers in the real page; the sketch shortens them.)

### Sections and their data

| Section | Data | When unavailable |
|---|---|---|
| Action summary | resolved `to` (PR #1) + decoded input + status + revert reason | shows "Call to 0x… (method 0x4b8a3529)" |
| Status / revert reason | receipt status; revert data from the call tree root `output` when `error` is set | replay with `eth_call` at the parent block, labelled "replayed at the previous block; may differ if earlier transactions in the same block changed state"; if that also fails: "Reverted (reason unavailable)" |
| Block, confirmations, timestamp | tx/receipt, block (already fetched), `latest` from the block store | pending: "Pending" |
| Fee, gas price split, burnt fee | `gasUsed × effectiveGasPrice`; base fee from the block; priority = effective − base; burnt = base × gasUsed | legacy tx (no base fee): show gas price only |
| Type, nonce, position | tx `type`, `nonce`, `transactionIndex` | — |
| Input data | decoded call | rules in "Decoding" |
| Logs tab | receipt logs, decoded | raw topics/data per log |
| Internal calls tab | call tree (`callTracer`) | tab shows "This node does not support call tracing" |
| Internal transfers (overview) | call-tree nodes with `value > 0` below the root | row hidden |
| State tab | `prestateTracer` diff: per address balance, nonce, code and storage slot changes | tab shows "This node does not support state diffs" |
| Raw tab | tx and receipt JSON as returned by the node | — |

Rules settled for these sections:

- **Revert reason.** When a call tree is available, it is the only source: never replay.
  Root `error` set and `output` non-empty → decode `output` (see Decoding). `output`
  empty (`revert()`, `require(false)`) → "Reverted without a reason". `error` is not a
  revert (out of gas, invalid opcode, stack errors) → show the node's `error` string,
  e.g. "Reverted: out of gas". Receipt status 0 but no `error` on the root → "Reverted"
  plus the deepest failed frame's error if any. The `eth_call` replay is used only when
  no call tree is available.
- **Internal transfers** (Overview row) are frames below the root that actually moved
  ETH: type `CALL`, `CREATE`, `CREATE2` or `SELFDESTRUCT` with `value > 0`, excluding
  any frame that failed or sits under a failed frame (its transfer was rolled back).
  `DELEGATECALL`, `CALLCODE` and `STATICCALL` frames never count. The Internal calls tab
  still shows every frame, with rolled-back value marked "reverted".
- **Internal call count** (tab badge and block row) = number of frames excluding each
  transaction's root, failed frames included.

Internal calls tab: the tree from the root call, each node showing call type
(CALL/STATICCALL/DELEGATECALL/CREATE…), from → to (labelled), decoded function and
arguments, value if non-zero, gas used, decoded return value or error. Failed frames
are marked and expanded; others collapsed below the first level. Contract creation
roots show the created address.

State tab: one block per touched address (labelled), rows for balance (before → after,
with the ETH delta), nonce, code (changed: yes/no, size), and storage (slot: before →
after, hex). The coinbase/fee-recipient entry is shown last and marked as such.

## Block page

```
← Block #5  ‹ ›                                 12 s ago (12/13/2026 3:52:00 PM)
Overview
  Transactions   1 transaction (1 failed) and 1 internal call
  Fee recipient  0x0000…0000
  Block reward   0.0000060 ETH (priority fees; burnt fees shown below)
  Size           1,204 bytes
  Gas used       30,957 / 30,000,000 (0.10%)  [bar]  −99.8% vs target
  Base fee       0.590182 Gwei
  Burnt fees     0.0000183 ETH
  Extra data     "anvil" (hex 0x616e76696c)
  Withdrawals    0     Blob gas  0 used · 0 excess
  Hash / Parent hash   (with copy; parent links to block N−1)

Transactions
  Hash      Method    From → To              Value   Fee        Status
  0x5022…   borrow    0xf39f… → Vault 0xe7…  0 ETH   0.0000243  ✗
```

| Field | Data | When unavailable |
|---|---|---|
| Prev / next | block number ± 1; next disabled at the head | — |
| Transactions + failed count, fees | receipts: `eth_getBlockReceipts`, else per-tx `eth_getTransactionReceipt` (8 concurrent) | fee/status columns show "—" while loading |
| Internal calls count | `debug_traceBlockByNumber` + callTracer, else per-tx `debug_traceTransaction` | row says "n transactions" only |
| Block reward | Σ (effectiveGasPrice − baseFee) × gasUsed over receipts | "—" |
| Gas target % | gasUsed vs gasLimit / 2 | — |
| Burnt fees | baseFee × gasUsed | hidden on pre-1559 blocks |
| Extra data | UTF-8 decode if printable, always with hex | hex only |
| Withdrawals, blob gas | block fields if present | rows hidden |
| Method column | 4-byte selector decoded via the resolved `to` ABI, else selector index (single candidate), else the selector hex; empty input: "Transfer"; creation: "Create" | — |

Cost limits: per-tx fallbacks (receipts, traces) run only for blocks with at most
200 transactions; above that the page shows the counts it has and a note "Per-transaction
details skipped for large blocks". Local dev blocks are far below this.

## Decoding (shared)

Rules are the base spec's 2.1–2.3, restated as the contract for both pages:

- **Calls:** resolve the target (PR #1 `useResolution`); decode with its ABI. If the
  resolved ABI has no function with that selector, the call is shown raw with "not in
  <Name>'s ABI" and, if the selector index has exactly one candidate, that decoding is
  shown underneath labelled "matched by selector (other contract)". For a
  `DELEGATECALL` frame the code that runs is the frame's `to`, so its ABI is used. If
  unresolved, use the function selector index: one candidate → decode and mark "matched
  by selector"; several distinct signatures → raw data plus the candidate list; none →
  raw data.
- **Events:** decode with the emitting address's ABI, else the event index by topic0
  with the same ambiguity rule. Indexed arguments are marked.
- **Errors:** `Error(string)` → the message; `Panic(uint256)` → code and meaning
  (0x01 assert, 0x11 overflow, 0x12 division by zero, 0x21 enum, 0x22 storage bytes,
  0x31 pop empty, 0x32 out of bounds, 0x41 memory, 0x51 zero function); custom error →
  name and arguments via the error index (same ambiguity rule); else raw revert data.
- **Return values** in the call tree: decoded with the called function's outputs when
  the function was decoded; else raw.
- Arguments render by type: addresses as `AddressLabel`, integers raw, bytes as hex,
  bool, string, arrays/tuples expanded one level and collapsible beyond.
- Every decoded block has a "raw" toggle.

## Data layer

- `capabilities`: per network, per session, lazily probed, cached in memory:
  `callTracer`, `prestateDiff`, `blockReceipts`, `traceBlock`. A method counts as
  unsupported on JSON-RPC error codes -32601/-32004 or a "not supported/not found"
  message; other errors are treated as transient and not cached.
- Probing uses the first real request (no synthetic probe transaction): e.g. the first
  `eth_getBlockReceipts` call either succeeds (cache `true`) or fails as unsupported
  (cache `false`, fall back).
- Capability results are keyed by `rpcUrl` (the same key as `getHttpClient`) and are
  cleared on chain reset (`epoch` change) and on network switch, so a node replaced on
  the same URL is probed again.
- Query keys include network id and `epoch` (chain reset), as in PR #1.
- Address resolution (PR #1 `useResolution`, one `eth_getCode` + one storage read per
  distinct address, only when artifacts are loaded) is outside the 200-transaction
  receipt/trace cap. React Query dedupes per address; for blocks above the cap the
  transaction table shows plain addresses and does not resolve them.
- The Raw tab shows the node's JSON as returned (`eth_getTransactionByHash`,
  `eth_getTransactionReceipt` via a raw `request` call), not viem's formatted objects.
- Call-tree normalisation: callTracer output → `{ type, from, to, value, gas, gasUsed,
  input, output, error, revertReason?, calls[] }` with bigint numbers; `trace_transaction`
  is not used (callTracer is available on both target nodes).

## Testing

- Pure units (Vitest, fixtures): capability error classification; call-tree
  normalisation (Anvil and Hardhat callTracer fixtures); internal-transfer extraction;
  state-diff normalisation (new prestate diff fixtures); fee/burnt/reward maths; panic
  table; call/event/error decoding including ambiguity and fallback paths; method-column
  label; block-reward from receipts; extra-data decoding.
- New fixtures captured by extending `test/fixtures/regenerate.sh`: prestate diff for
  the deposit and borrow txs (both nodes), `eth_getBlockReceipts` for the borrow block
  (Anvil), `debug_traceBlockByNumber` for that block (Anvil), and the Hardhat
  "not supported" error bodies for the latter two.
- Manual acceptance in a browser against Anvil and against a Hardhat node with the
  sample contracts mounted.

## Acceptance criteria

1. Reverted `borrow` on Anvil: the action summary and status show
   `Insufficient(required: 2000000000000000000, actual: 1000000000000000000)`; the
   Internal calls tab shows `Vault.borrow` → `Oracle.getPrice` with the failing frame
   marked; the State tab lists the sender's balance and nonce change.
2. Successful `deposit`: decoded input `deposit()`, value 1 ETH, Logs tab shows
   `Deposited(user: 0xf39f…, amount: 1000000000000000000)` with `user` marked indexed;
   fee and burnt fee are shown and add up with the gas price split.
3. The same two pages against a Hardhat node give the same decoded content.
4. With no artifacts mounted, both pages still render every section with raw values
   and the selector-only fallbacks; nothing throws.
5. Against a node without `debug_*`: Internal calls and State tabs show their
   "not supported" line; the revert reason comes from the replay with its caveat.
6. Block page for the borrow block shows the method `borrow`, status ✗, fee, failed
   count 1, internal calls count, block reward and burnt fees; prev/next work; on
   Hardhat the same values come from the per-tx fallbacks.
7. A block with no transactions shows "0 transactions" and makes no receipt or trace
   calls (address resolution of the fee recipient is allowed).
8. lint, typecheck, test and build pass.

These join the 2.0.0 acceptance list; the base spec's phase-2 criteria 4–6 are
superseded by 1, 3 and 5 here.

## Release

- Same 2.0.0 release: CHANGELOG "Added" gains the tx and block page items; README's
  feature list is updated. No version bump.
- Work happens on a new branch from `main` (PR #1 is merged).

## Left to the builder

- Component split of the two pages (the pages must not grow into single large files;
  aim for one component per section/tab).
- Visual styling within the existing Tailwind look; tabs are keyboard-accessible
  (`role="tablist"`, arrow keys).
- Exact empty/hint copy beyond the strings given here.
- Whether the action summary and the Status row share a component.

## Calls made by the author (not decided by the user)

- Ships in 2.0.0 (user's decision); the base spec's phase 2 is replaced by this
  document.
- State tab is included because both target nodes support the prestate diff tracer
  (probed); storage shown as raw slots.
- `trace_transaction` is dropped in favour of callTracer on both nodes.
- Per-tx fallback cap of 200 transactions per block.
- No coloured "transaction actions" strip; Method column instead.
- ETH amounts formatted as ETH; contract arguments stay raw integers.
- Probing piggybacks on real requests; no synthetic probes.
- Revert rule: a trace, when present, is the only source; replay only without one.
- Internal transfers exclude rolled-back frames and delegate/static calls.
- Internal call count excludes roots.
- Resolved-ABI miss: raw plus a single selector-index candidate labelled as from another
  contract; DELEGATECALL frames decode with the implementation (`to`) ABI.
- Capability cache keyed by `rpcUrl`, cleared on reset and network switch.
- Legacy fee split keyed on the block lacking `baseFeePerGas`, not on tx type 0.
- Confirmations = latest − block + 1.
