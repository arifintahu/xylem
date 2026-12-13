# Test fixtures

Real build output and real JSON-RPC responses from two local nodes, captured on 2026-12-13.
Nothing here is hand-written except the two contracts and the sample project configs.
Tests for artifact parsing, bytecode matching and (2.1.0) call traces read these files.

## Contents

| Path | What |
|---|---|
| `contracts/Oracle.sol`, `contracts/Vault.sol` | The two sample contracts (Solidity 0.8.28). `Vault` has one immutable (`oracle`), a custom error and an event. |
| `foundry-sample/` | Foundry project: `src = "../contracts"`, `script/Deploy.s.sol`. |
| `hardhat-sample/` | Hardhat 3 project with its own `package.json` and lockfile. Not a Xylem dependency. |
| `artifacts/out/{Oracle,Vault}.sol/*.json` | Foundry artifacts (copied from `foundry-sample/out/`). |
| `artifacts/broadcast/Deploy.s.sol/31337/run-latest.json` | Foundry broadcast file for chain 31337. |
| `artifacts/hardhat/contracts/{Oracle,Vault}.sol/*.json` | Hardhat 3 artifacts (copied from `hardhat-sample/artifacts/`). |
| `rpc/anvil-*.json`, `rpc/hardhat-*.json` | JSON-RPC `result` values (not the envelope). Rejected calls are the full error object, file name ends in `-error`. |

Addresses (both nodes, account #0, nonce 0 and 1): Oracle `0x5FbDB2315678afecb367f032d93F642f64180aa3`,
Vault `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`. The Vault constructor receives the Oracle address.

Transactions on each node, all from account #0 `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`:
`Vault.deposit()` with 1 ether, `Oracle.setPrice(0x…00a1, 2)`, then
`Vault.borrow(0x…00a1, 1e18)` with `--gas-limit 300000`. The borrow needs `1e18 * 2` and the balance is `1e18`, so it reverts
with `Insufficient(2000000000000000000, 1000000000000000000)` (selector `0xe8620800`).

| | deposit tx | borrow tx (reverted, status 0x0) |
|---|---|---|
| Anvil | `0x2492713369e9b79a763ce94b84cea09f54c0c9bc9eeb242bf285f65777c88bd1` | `0x5022f023a5731fbd36aacb385623495225d77a442771589102b94f7a1d1a631b` |
| Hardhat | `0x0ecbbbe987cc9b8d432f2e035bc8a6b80b4fa9eec605a61e8dd6ae3b7a4885fa` | `0xa41bb99cb7222b428bdfa97a841eec8d9dae673674547355ca4aa8a714534387` |

The setPrice transaction (account #0 nonce 3) is sent but has no fixture.

File names: `anvil-{code-oracle,code-vault}.json`, `anvil-{deposit,borrow}-{tx,receipt,calltracer,parity}.json`;
`hardhat-{code-oracle,code-vault}.json`, `hardhat-{deposit,borrow}-{tx,receipt,trace,calltracer}.json`,
`hardhat-borrow-parity-error.json`;
`{anvil,hardhat}-{deposit,borrow}-prestate-diff.json`, `{anvil,hardhat}-block5.json`, `anvil-block5-{receipts,calltracer}.json`,
`hardhat-block5-{receipts,calltracer}-error.json`. `hardhat-*-trace.json` is the default (struct log) tracer;
`hardhat-borrow-trace.json` is about 274 KB (786 struct logs).

Block and state-diff files (the borrow is block 5; deploys are blocks 1-2, deposit 3, setPrice 4):
`{anvil,hardhat}-{deposit,borrow}-prestate-diff.json` (`debug_traceTransaction` with `prestateTracer`, `diffMode: true`; `{pre, post}`),
`{anvil,hardhat}-block5.json` (`eth_getBlockByNumber("0x5", true)`, full transactions),
`anvil-block5-receipts.json` (`eth_getBlockReceipts`, array of one receipt), `anvil-block5-calltracer.json` (`debug_traceBlockByNumber` with `callTracer`,
array of `{txHash, result}`), `hardhat-block5-receipts-error.json` and `hardhat-block5-calltracer-error.json` (both `-32004 Method ... is not supported`).

Capability matrix (Anvil 1.7.1 / Hardhat 3.25.0):

| Method | Anvil | Hardhat 3 |
|---|---|---|
| `debug_traceTransaction` + `callTracer` | yes | yes |
| `debug_traceTransaction` + `prestateTracer` (`diffMode`) | yes | yes |
| `trace_transaction` | yes | no (-32004) |
| `eth_getBlockReceipts` | yes | no (-32004) |
| `debug_traceBlockByNumber` + `callTracer` | yes | no (-32004) |

## Tool versions

- forge / anvil / cast 1.7.1 (anvil commit `4072e48705af9d93e3c0f6e29e93b5e9a40caed8`), solc 0.8.28, Foundry default EVM `prague`, optimizer off.
- Hardhat 3.25.0 (`npm view hardhat dist-tags`: `latest` 3.25.0, `hh2` 2.30.0). Node reports `HardhatNetwork/3.25.0/@nomicfoundation/edr/0.3.8`, chain id 31337. solc 0.8.28, EVM target `cancun`, optimizer off.
- Node 24.22.1, npm 11.19.1.

## Regenerate

`regenerate.sh` deploys, sends the three transactions and writes the `rpc/` and `artifacts/` files for one toolchain. Start a FRESH node first
(addresses and tx hashes depend on a new chain), run the script, then stop the node. Optional third argument is an output directory (default: this directory).

```sh
# Foundry / Anvil
anvil --port 8546 &
sh test/fixtures/regenerate.sh anvil 8546

# Hardhat 3 (first run does npm install in hardhat-sample)
(cd test/fixtures/hardhat-sample && npx hardhat node --port 8547) &
sh test/fixtures/regenerate.sh hardhat 8547
```

The script deploys contracts and sends transactions, so run it only against a fresh, throwaway node.

Requires forge, anvil, cast, Node and npm on PATH. The script uses Anvil account #0 (public test key). Re-running against fresh nodes reproduces the committed files
except block hashes and timestamps (`blockHash`, `blockTimestamp`, broadcast `timestamp` and `commit`); tx hashes, addresses, code, traces and artifacts are identical.
The script sets `--gas-limit` on every send to the Hardhat node (see gotchas below).

Hardhat's account #0 is the same key and address as Anvil's, so addresses are identical on both nodes.

## Findings

### Setup gotchas

- **Foundry, sources outside the project root.** `src = "../contracts"` works, but a script that imports `../../contracts/…`
  (or a remapping to it) fails on this machine (`Source "contracts/Oracle.sol" not found`), and a remapping makes forge compile
  the same files twice under two source paths (`out/contracts/…` with `../contracts/…` metadata). The two builds have different
  CBOR metadata hashes, so code deployed from the script would not match `out/Vault.sol/Vault.json` byte for byte.
  `Deploy.s.sol` therefore has no imports and deploys with `vm.deployCode("Vault.sol:Vault", args)`. The broadcast file still records
  `contractName` and `arguments` for each `CREATE`.
- **Hardhat 3 refuses sources outside the project root** (`HHE900: The file is not inside your Hardhat project`), so `paths.sources = "../contracts"` does not work.
  `npm run build` copies `../contracts` to a git-ignored `./contracts` first. Artifacts are then at `artifacts/contracts/<File>.sol/<Name>.json`.
- **cast against the Hardhat 3 node.** `cast send` and `cast call` fail with `-32602 duplicate field 'data'` (cast sends both `data` and `input`
  in `eth_estimateGas` / `eth_call`). `cast send --gas-limit N` skips estimation and works; `cast call` does not work. Not a Xylem concern, but it affects anyone
  following these steps.
- **Reverted tx on the Hardhat node.** `eth_sendRawTransaction` of the reverting borrow returns an error (code 3, `VM Exception while processing transaction: reverted
  with custom error 'Insufficient(2000000000000000000, 1000000000000000000)'`, `data` = the revert bytes) with no transaction hash, but the tx is mined
  (block 5, receipt status `0x0`). The hash was read from the block. Anvil returns the hash normally with `--gas-limit` set.
- Absolute paths: `artifacts/out/Vault.sol/Vault.json` has the author's absolute source path in `metadata.settings.compilationTarget`. Do not assert on it.

### Hardhat artifact format

- Hardhat 3.25.0 writes `_format: "hh3-artifact-1"`. Top-level keys: `_format, contractName, sourceName, abi, bytecode, deployedBytecode,
  linkReferences, deployedLinkReferences, immutableReferences, inputSourceName, buildInfoId`. `bytecode` and `deployedBytecode` are `0x`-prefixed strings
  (Foundry nests them: `deployedBytecode.object`).
- **It lists immutable references**, at the top level of the artifact: `immutableReferences: { "<astId>": [{ "start": 221, "length": 32 }, { "start": 664, "length": 32 }] }`
  (Vault; `{}` for Oracle). Offsets are identical to Foundry's `deployedBytecode.immutableReferences` for the same source (Foundry uses AST id `177`, Hardhat `51`; the key is irrelevant, the ranges are what matter).
  This differs from what the design spec assumed ("Hardhat artifacts may not list immutable ranges").
- `sourceName` is `contracts/Vault.sol`; `inputSourceName` is `project/contracts/Vault.sol`. There is no `.dbg.json`; `buildInfoId` names files in `build-info/`
  (`solc-0_8_28-<hash>.json` and `.output.json`). Each contract dir also has a generated `artifacts.d.ts` (not JSON).
- Hardhat 2 (source: `hardhat@2.30.0` on npm, `types/artifacts.d.ts` and `internal/constants.js`, read from the registry, Hardhat 2 not installed):
  `_format: "hh-sol-artifact-1"`, keys `contractName, sourceName, abi, bytecode, deployedBytecode, linkReferences, deployedLinkReferences`,
  **no `immutableReferences`**. Debug info is in a sibling `<Name>.dbg.json` (`hh-sol-dbg-1`) pointing at `build-info/*.json` (`hh-sol-build-info-1`).
  So 2 vs 3 differs by format name, two extra keys in 3 (`immutableReferences`, `inputSourceName`, `buildInfoId`) and the missing `.dbg.json`, not only field names.
  Hardhat 2 artifact output itself was not generated here ("not checked" beyond the type definitions).
- Detect by `_format` prefix (`hh-sol-artifact-1` vs `hh3-artifact-1`) rather than by directory shape; a Hardhat 2 contract with immutables cannot get ranges without build-info.

### Bytecode matching (verified on these files)

- Deployed Oracle code equals its artifact `deployedBytecode` exactly on both toolchains.
- Deployed Vault code equals the artifact `deployedBytecode` once the immutable ranges (two 32-byte slots) are zeroed in the on-chain code. Verified for Foundry (on Anvil) and Hardhat (on the Hardhat node).
- Foundry and Hardhat produce different CBOR metadata for the same source (different source paths), so the same contract compiled by the two tools differs in the trailing 51 bytes (metadata length `0x0033`)
  only. After stripping the CBOR tail and zeroing immutables, Anvil's on-chain Vault code equals the Hardhat artifact. Foundry's EVM target was `prague`, Hardhat's `cancun`; the output was identical.

### Trace methods

| Node | Call | Result |
|---|---|---|
| Anvil 1.7.1 | `debug_traceTransaction(hash, {"tracer":"callTracer"})` | **Accepted.** Root `gas` can be lower than `gasUsed` (`anvil-deposit-calltracer.json`: `0x5e2b` vs `0xb073`); do not assume `gasUsed <= gas`. Geth-style call tree: `from, gas, gasUsed, to, input, output, error, calls[], value, type`. Reverted borrow: root `error: "execution reverted"`, `output` = revert data, one child `STATICCALL` to the Oracle. Deposit has no `output`, no `calls`. |
| Anvil 1.7.1 | `trace_transaction(hash)` | **Accepted.** Parity-style flat array: `action{from,callType,gas,input,to,value}, result{gasUsed,output}, subtraces, traceAddress[], type, blockHash, blockNumber, transactionHash, transactionPosition`, failed frames carry `error: "Reverted"`. `blockNumber` is a number, not hex. Root `gasUsed` differs from callTracer's (`0x2551` vs `0x78ed` for borrow). |
| Anvil 1.7.1 | `debug_traceTransaction(hash)` (default struct logs) | Not saved. Returned `{failed, gas, returnValue, structLogs: []}` with an empty `structLogs` for the reverted borrow. |
| Hardhat 3.25.0 | `debug_traceTransaction(hash)` (default) | **Accepted.** Struct-log trace `{failed, gas, returnValue, structLogs[]}`; each log has `pc, op, gas, gasCost, depth, stack, refund` (no `memory`, no `storage`, no `error`). 786 logs for the borrow. |
| Hardhat 3.25.0 | `debug_traceTransaction(hash, {"tracer":"callTracer"})` | **Accepted.** Same shape as Anvil's callTracer output (same keys; same child call, same input/output/error). The only difference seen is the root `gas` (`0x493e0` = the full 300000 gas limit on Hardhat, `0x44044` on Anvil). |
| Hardhat 3.25.0 | `trace_transaction(hash)` | **Rejected:** `{"code":-32004,"message":"Method trace_transaction is not supported","data":{"message":"Method trace_transaction is not supported"}}` (`rpc/hardhat-borrow-parity-error.json`). |

Consequence for the design (section 2.4): the Hardhat node supports the call tracer directly, so the "rebuild the call tree from opcodes" option is not needed for Hardhat 3.25.0.
Probe order `debug_traceTransaction` + `callTracer`, then `trace_transaction`, covers both nodes; the struct-log path is only a fallback for older or other nodes.
Only Hardhat 3.25.0 was tested; older Hardhat 2 nodes were not.

### Other response shape differences (tx / receipt)

- Anvil receipts include `blobGasPrice` and `blockTimestamp`; Hardhat receipts do not. Both include `effectiveGasPrice`, `status`, `logs`, `contractAddress`.
- Both nodes put the revert in the receipt as `status: "0x0"` with empty `logs`. Neither receipt contains a revert reason; it is only available from the trace output (`output` of the root call) or from `eth_call` replay.
