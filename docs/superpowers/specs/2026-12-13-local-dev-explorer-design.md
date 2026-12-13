# Xylem as a drop-in explorer for local EVM development

Date: 2026-12-13
Status: approved 2026-12-13
Scope: phases 1 and 2 are designed here. Phases 3 and 4 are a roadmap only.

## Intent

A developer building a dapp against a local chain (Anvil or Hardhat node) has no
explorer. Their app shows a transaction hash and nothing to click. Quicklend says so in
its own code: "local chains have no explorer, so the hash is shown without a link".

Xylem becomes that explorer. A developer adds one service with a pinned image tag to
their `docker-compose.yml`, points their app's explorer URL at it, and every tx hash
opens a page that shows the decoded call, decoded events, the revert reason and the
call trace, using the ABIs of the contracts they are developing.

First consumer: quicklend (`../quicklend`, Anvil on chain id 31337, Foundry contracts in
`packages/contracts`).

## Goals

1. One published, versioned image runs against any chain without a rebuild.
2. Works on a fresh local chain: zero blocks, automine with no activity, node restarts.
3. Another app can link to `<xylem>/tx/<hash>` and `<xylem>/address/<addr>` and land on
   the right chain.
4. The tx page explains a transaction using the developer's own ABIs.
5. The existing static deployment (Vercel, public chains) keeps working from the same
   codebase.

## Non-goals

- No backend, database or indexer. Xylem stays a static app.
- No source-level debugging (source maps, step-through, opcode view).
- No contract verification service or Sourcify/Etherscan lookups.
- No file watching. New artifacts are picked up on page reload.
- Phases 3 and 4 (below) are not built in this work.
- Changes to quicklend are a separate change in that repo; this doc only states what
  quicklend needs to add.

## Anti-goals

- Requiring a rebuild, a config file or a login to try it. Env vars alone must be
  enough.
- A feature that silently shows wrong data. When decoding or tracing is unavailable or
  ambiguous, the page says so and shows the raw value.
- Breaking the page for nodes that lack `debug_*` methods.

## Constraints

- Stack stays as is: Vite, React 19, viem, wagmi, zustand, React Query, Tailwind. The
  repo uses npm (`package-lock.json`); keep npm.
- All RPC calls come from the browser. `XYLEM_RPC_URL` must be reachable from the
  developer's browser (`http://localhost:8545`), not the compose-internal hostname
  (`http://anvil:8545`). The README must state this.
- Target nodes: Anvil (Foundry artifacts) and Hardhat node (Hardhat artifacts). The
  user decided Hardhat stays in scope. Hardhat 3, the current major, is the target;
  Hardhat 2 artifacts are read too if the format difference is small, which the builder
  checks first. Other nodes get the base explorer, with trace features hidden when the
  methods are missing.
- There is no Hardhat consumer project. The builder creates a minimal Hardhat 3 sample
  project under `test/fixtures/` (one contract with a custom error, one that calls
  another, one with an immutable) and uses it for fixtures and manual checks.
- No tests exist today. This work adds a test runner for the new pure logic.

## Approaches considered

**A. Static image, runtime config, mounted artifacts (chosen).** The container writes
`config.json` from env at start. Nginx serves mounted build artifacts under
`/artifacts/` with a JSON directory listing; the browser crawls it to load ABIs. Keeps
Xylem serverless and keeps one build for local and Vercel. Cost: no file watching, and
address-to-ABI matching happens in the browser.

**B. Sidecar process.** A Node server watches artifacts and can cache a chain index.
Rejected for now: Xylem stops being backendless, two things to version, local and
Vercel builds diverge. Revisit only if A's in-browser work proves too slow.

**C. Hardhat plugin / Foundry wrapper.** One integration per toolchain and nothing for
a Docker Compose stack like quicklend's. Could be a thin layer over A later.

The user picked A.

## Phase 1: drop-in image

### 1.1 Runtime configuration

The app loads its network list at startup from `GET /config.json`, before React
renders. `src/config/wagmi.ts` builds the wagmi config at module load today, so startup
becomes: fetch config, then initialise stores and wagmi, then render.

Resolution order:

1. `/config.json` returns 200 with at least one valid network: use it.
2. Otherwise fall back to build-time `VITE_CHAIN_*` variables (existing behaviour, used
   by Vercel deployments).
3. Neither present: render a full-page "No network configured" screen that shows the
   env vars to set. Today this case throws at `getNetworks()[0].id`.

`config.json` keeps the existing schema (`networks[]` with `id` = chain id, `name`,
`rpcUrl`, `wsUrl`, `currency`, `blockExplorerBaseUrl`) and gains one optional top-level
field:

```json
{ "networks": [ ... ], "artifacts": { "url": "/artifacts/" } }
```

The build-time `import.meta.glob('../../config/config.json')` is removed. Anyone using
it moves the file to `public/config.json`. Today the env network and the config-file
networks are merged; after this change a valid `/config.json` wins and the `VITE_*`
network is ignored. This is a breaking change, so the release is **2.0.0**.

In the Docker image, an entrypoint script in `/docker-entrypoint.d/` writes
`config.json` from env when no file is mounted at that path:

| Variable | Required | Default |
|---|---|---|
| `XYLEM_RPC_URL` | yes | none |
| `XYLEM_CHAIN_ID` | yes | none |
| `XYLEM_WS_URL` | no | `XYLEM_RPC_URL` with `http` replaced by `ws` |
| `XYLEM_CHAIN_NAME` | no | `Local <chainId>` |
| `XYLEM_CURRENCY_SYMBOL` | no | `ETH` |
| `XYLEM_CURRENCY_NAME` | no | `Ether` |
| `XYLEM_CURRENCY_DECIMALS` | no | `18` |

Multi-chain users mount their own `config.json`. If required vars are missing and no
file is mounted, the container still starts and the app shows the "No network
configured" screen.

The Dockerfile drops the `VITE_*` build args (two of them never matched the names the
code reads). `README.md` and `.env.example` are corrected to the names the code uses.

### 1.2 Image publishing

A GitHub Actions workflow builds `linux/amd64` and `linux/arm64` and pushes to
`ghcr.io/arifintahu/xylem`:

- on tag `vX.Y.Z`: tags `X.Y.Z`, `X.Y`, `X`, `latest`
- on push to `main`: tag `edge`

A second workflow runs lint, typecheck, tests and build on pull requests.

Releases: **2.0.0 is phase 1**, **2.1.0 is phase 2**. Each is its own branch, PR and
acceptance pass. The workflows are part of this work. Pushing the `v*` tag and making
the GHCR package public are the repo owner's steps; until then acceptance runs against
a locally built image (`docker build -t xylem:dev .`).

### 1.3 Deep links

Routes stay `/tx/:hash`, `/address/:address`, `/block/:number`, because that is the URL
shape wagmi and other apps already build from a `blockExplorers` URL.

- Optional query `?chain=<chainId>` selects the network for that page load. An unknown
  chain id shows an error that lists the configured chains.
- Without `?chain`, the active network is the last selected one if it still exists in
  the loaded config, else the first configured network.
- `networkStore` persists only `activeNetworkId`. The network list always comes from
  the loaded config. Today the whole list is persisted, so config changes never appear
  after the first visit.

### 1.4 Local-chain behaviour

- **Short chains.** The initial fetch asks for `max(0, latest - 9) .. latest` instead of
  ten fixed blocks.
- **Quiet chains.** "Connected" means the RPC answered, not that a block arrived. With
  automine and no activity the dashboard shows the current height and "Waiting for
  transactions" in the empty lists.
- **WebSocket failure.** If the WebSocket transport errors, fall back to HTTP polling
  for the rest of the session. The header shows `Live (WS)`, `Live (polling)` or
  `Disconnected`, with the RPC URL and the error on hover.
- **Chain reset.** Anvil restarts with the same genesis hash, so genesis cannot be used
  to detect a restart. A reset is detected when the latest block number is lower than
  the highest one seen, or when the hash of the last seen block at its height has
  changed. On reset: clear the block store, clear the React Query cache, reload
  artifacts (1.5), and show a dismissible "Chain was reset" notice.
- **Tx page edge cases.** Pending tx (no receipt): show the tx fields with a "Pending"
  status and refetch until mined. Contract creation (`to` is null): show "Contract
  creation" linking to the created address from the receipt. Not found: say the hash
  does not exist on this chain, and mention chain reset as a likely cause on local
  chains.
- **Errors.** Detail pages show the RPC error message and a retry button instead of
  "Error loading…".
- **Search.** Visible at all widths (today it is hidden below `lg`). Also accepts a
  contract name from loaded artifacts.
- **Navigation.** The back arrow goes back in history, falling back to home.

### 1.5 Artifact loading

The developer mounts build output under `/artifacts/` in the container. Nginx serves
that path read-only with `autoindex on; autoindex_format json;` and `Cache-Control:
no-store`. Autoindex is enabled for that location only.

Supported inputs, detected by shape rather than by configured type:

| Mount | Source | Used for |
|---|---|---|
| `/artifacts/out` | Foundry `out/` | ABI, deployed bytecode, immutable references |
| `/artifacts/hardhat` | Hardhat `artifacts/` | ABI, deployed bytecode |
| `/artifacts/broadcast` | Foundry `broadcast/` | contract name ↔ deployed address, from `<script>/<chainId>/run-latest.json` |

The browser crawls the listing once per page load, skipping `build-info/`, `*.dbg.json`
and Foundry test and script outputs (`*.t.sol/`, `*.s.sol/`). Only broadcast files for
the active chain id are read. The parsed result is cached in `sessionStorage` keyed by
each file's path and mtime from the listing, so a reload only refetches changed files.

When `artifacts.url` is absent or returns 404 (the Vercel case), everything works with
raw hex and a hint on the tx page: "Mount your build output to decode this."

The result is an in-memory registry:

- contracts: name, ABI, normalised deployed bytecode
- selector index: 4-byte function selector and error selector → candidate ABI items
- event index: topic0 → candidate ABI items
- labels: address → contract name (from broadcast files)

### 1.6 Resolving an address to a contract

Bytecode normalisation: strip the trailing CBOR metadata and zero the immutable ranges
where the artifact lists them.

1. **Identify the code at the address.** Fetch `eth_getCode`.
   - If a broadcast file labels the address and an artifact of that name exists, the
     label is used only when the normalised code matches that artifact. A mismatch
     means the label is stale (chain reset without redeploy); it is discarded.
   - If a broadcast label exists but no artifact of that name is loaded, the label is
     shown as a name only, marked "from broadcast, unverified", with no ABI.
   - Otherwise, compare against every artifact. Exactly one match is required.
2. **Proxy check, always.** Read the EIP-1967 implementation slot. If non-zero, resolve
   the implementation address through step 1 and decode calls and events with the
   implementation's ABI. The UI shows "`<ProxyName>` → `<Implementation>`".
3. **Unresolved.** Decoding falls back to the selector and event indexes.

Results are cached per address for the session and dropped on chain reset. Contracts
that share a name (three `MockERC20` deployments in quicklend) are shown as name plus
short address, `MockERC20 0x38a0…93D4`. Token symbols are phase 3.

Resolved names appear wherever an address is rendered: tx page, logs, trace, block tx
list, dashboard ticker, address page header.

## Phase 2: transaction debugger

The tx page becomes four sections. Each works on its own, so a missing capability
removes one section and leaves the others.

```
┌─────────────────────────────────────────────────────────────┐
│ ✗ Reverted   0x3fa1…c9e2                                    │
│ InsufficientCollateral(required: 1500000000, actual: 1200…) │
│ Block 131 · 12s ago · From 0xf39F… → LendingPool            │
│ Value 0 ETH · Gas 84,112 / 300,000 (28%) · Nonce 14         │
├─────────────────────────────────────────────────────────────┤
│ Call      borrow(asset: MockERC20 0x38a0…, amount: 1000000000)│
├─────────────────────────────────────────────────────────────┤
│ Trace     ▾ LendingPool.borrow(0x38a0…, 1000000000)  84,112  │
│             ▸ PriceOracle.getPrice(0x5FbD…) → 2000…  3,201   │
│             ✗ revert InsufficientCollateral(…)              │
├─────────────────────────────────────────────────────────────┤
│ Events    (none: transaction reverted)                      │
└─────────────────────────────────────────────────────────────┘
```

The sketch shows layout and content, not formatting rules. Integer arguments are shown
as raw integers; scaling by token decimals and token symbols are phase 3.

### 2.1 Decoded call

Resolve `to` (1.6), decode `input` against its ABI. Show function name and named
arguments; address arguments render with their labels. A toggle shows raw calldata.

If the target is unresolved, look the selector up in the index. One candidate: decode
and mark "matched by selector". Several candidates with different signatures: show the
raw calldata and list the candidates. None: raw calldata.

### 2.2 Decoded events

Each log is decoded against the ABI of the emitting address (1.6), falling back to the
event index by topic0 with the same ambiguity rule. Show event name and named
arguments, indexed ones marked. A per-log toggle shows raw topics and data.

### 2.3 Revert reason

For a reverted tx, the reason is shown at the top of the page, decoded as:

- `Error(string)`: the message
- `Panic(uint256)`: the code and its meaning (overflow, division by zero, …)
- custom error: name and arguments from the error selector index
- unknown selector: the raw revert data

The revert data comes from the trace (2.4). If no trace is available, replay the call
with `eth_call` at the parent block and label the result "replayed at the previous
block; may differ if earlier transactions in the same block changed state".

### 2.4 Call trace

Capability is probed once per network and cached for the session:

1. `debug_traceTransaction` with `{ tracer: "callTracer" }` (Anvil).
2. `trace_transaction` (Parity style, also Anvil).
3. `debug_traceTransaction` struct logs (Hardhat node), with the call tree rebuilt from
   the opcodes.
4. None: the Trace section is replaced by one line saying the node does not support
   tracing.

All three sources are normalised to one tree shape: call type, from, to, value, gas
used, input, output, error, children. Each node is decoded like 2.1 and shows the
contract label, function, arguments, return value and gas. Failed frames are marked and
expanded by default; the rest are collapsed below the first level.

Which methods and tracers each node supports must be verified against current Anvil and
Hardhat releases before the trace work is planned in detail; the probe order is the
design, the method details are not assumed. If the Hardhat node supports a call tracer
directly, option 3 is dropped in favour of it.

Hardhat artifacts may not list immutable ranges. A Hardhat contract with immutables can
then fail the bytecode match in 1.6 and falls back to selector and event decoding; the
address page says "no artifact matched this bytecode". Reading Hardhat `build-info/` to
recover immutable ranges is not in this work.

## Quicklend integration (not part of this work)

The user decided this work changes Xylem only. Acceptance against quicklend uses a
compose override file kept outside the quicklend repo and never committed there. What
quicklend would add later:

```yaml
  xylem:
    image: ghcr.io/arifintahu/xylem:2
    ports: ["4000:80"]
    environment:
      XYLEM_RPC_URL: http://localhost:8545
      XYLEM_CHAIN_ID: "31337"
      XYLEM_CHAIN_NAME: QuickLend Local
    volumes:
      - ./packages/contracts/out:/artifacts/out:ro
      - ./packages/contracts/broadcast:/artifacts/broadcast:ro
    depends_on:
      anvil: { condition: service_healthy }
```

plus `NEXT_PUBLIC_BLOCK_EXPLORER_URL=http://localhost:4000` for the web app. Its
history page and navbar already build `/tx/<hash>` and `/address/<addr>` links from
that value.

One thing to check there: the compose `deployer` service writes Forge output to
`/tmp/forge-out` inside its container, so the host `out/` may be stale or empty unless
contracts were also built on the host. The integration change must make the deployer's
output and broadcast files available to the Xylem mount (a shared volume, as it already
does for `/artifacts`).

## Testing

- Add Vitest. Unit tests for the pure logic: config resolution, artifact parsing, bytecode normalisation and matching, selector and event ambiguity
  rules, revert decoding, and normalisation of each trace format into the tree.
  Fixtures are small real artifacts and real trace responses captured from Anvil and from a Hardhat node running the sample project.
- A shell test for the entrypoint script: env in, `config.json` out.
- No end-to-end browser suite in this work. Acceptance is checked by hand against
  quicklend's local stack.

## Acceptance criteria

1. `docker run -e XYLEM_RPC_URL=http://localhost:8545 -e XYLEM_CHAIN_ID=31337 -p 4000:80
   ghcr.io/arifintahu/xylem:2.0` against a just-started Anvil (block 0) shows the
   dashboard as connected with an empty-state message and no console errors.
2. Changing the env vars and restarting the container changes the network shown, in a
   browser that had visited before.
3. Restarting Anvil while the page is open clears the lists and shows the reset notice
   within a few seconds.
4. With quicklend's stack running and artifacts mounted, a successful `supply` tx page
   shows the function name, named arguments, contract names in place of addresses, and
   decoded events.
5. A reverted `borrow` tx page shows the decoded custom error at the top and a trace
   with the failing frame marked. The same holds for a reverted tx from the Hardhat
   sample project against a Hardhat node with `/artifacts/hardhat` mounted.
6. The same page against a node without `debug_*` or `trace_*` shows decoded call and
   events, a replayed revert reason with its caveat, and the "tracing not supported"
   line.
7. With no artifacts mounted, every page still works and shows raw hex.
8. A build with only `VITE_CHAIN_*` set and no `config.json` behaves as 1.x did.
9. `npm run lint`, `npm run build` and `npm test` pass in CI.

Criteria 1 to 3, 7 and 8 gate 2.0.0. Criteria 4 to 6 gate 2.1.0. "The image" means the
published tag once it exists, a local build before that.

## Roadmap (not designed here)

**Hardhat extras.** Names from Hardhat deployment-address files (Ignition,
hardhat-deploy) and immutable ranges from `build-info/`.

**Phase 3, local-chain tools.** Address transaction history by scanning the whole chain
in the browser (enabled below a block-count threshold), a Contracts page listing
everything from the artifacts, read and write contract forms, storage slot reader,
ERC-20 token details.

**Phase 4, dev-node controls.** Impersonate account, set balance, mine blocks, move
time, snapshot and revert, for Anvil and Hardhat methods, shown only when the node
supports them.

## Left to the builder

- File and module layout for the registry, decoder and trace code.
- Visual styling of the new sections, within the existing Tailwind look.
- Crawl concurrency and `sessionStorage` size handling (fall back to no cache when the
  quota is hit).
- Exact wording of empty, error and hint messages.

## Calls made by the author (not decided by the user)

- Release is 2.0.0 because the build-time `config/config.json` import is removed, and
  env and config-file networks are no longer merged.
- Phase 1 ships as 2.0.0 and phase 2 as 2.1.0; the owner pushes tags and sets the GHCR
  package public.
- Broadcast labels are verified against bytecode, and the proxy check always runs.
- Arguments are shown as raw integers and contract name plus short address in 2.x.
- Env var prefix `XYLEM_*` for the container; `VITE_CHAIN_*` kept as the static-build
  fallback.
- `?chain=<chainId>` query parameter rather than a chain segment in the path.
- Image registry is GHCR, multi-arch, with `edge` from `main`.
- Vitest for tests; no browser end-to-end suite.
- Hardhat 3 is the target major, tested against a sample project created for this
  work, since no real Hardhat project was named.
- Hardhat contracts are named by bytecode match only in this work.
- Names come from Foundry `broadcast/` rather than a project-specific deployments file.
