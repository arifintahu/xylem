# Changelog

## 2.0.0

### Breaking changes

- The network is loaded at runtime from `/config.json`. `config/config.json` is no longer compiled in; move it to `public/config.json`.
- A runtime `config.json` replaces the `VITE_*` network instead of merging with it. With no `config.json`, `VITE_CHAIN_*` still works as before.
- Development requires Node 22.12 or newer.

### Added

- Docker image `ghcr.io/arifintahu/xylem` (linux/amd64, linux/arm64), configured at start with `XYLEM_*` environment variables or a mounted `config.json`.
- `?chain=<chainId>` deep links select a network.
- Mount Foundry `out/` and `broadcast/` and Hardhat `artifacts/` under `/artifacts` to show contract names across the UI, in search, and on the address page. The footer shows how many contracts are loaded.
- Stream status (Live (WS), Live (polling), Disconnected) and a notice when the chain is reset.
- "No network configured" screen when neither `config.json` nor `VITE_CHAIN_*` is set.
- `examples/docker-compose.yml` with Anvil and Xylem.
- Release workflow publishing the image on `v*.*.*` tags and `edge` from `main`.
- Transaction page: action summary, revert reason (custom errors, `Error(string)`, `Panic`), fee split with burnt fee, internal ETH transfers, and Logs, Internal calls, State and Raw tabs. Calls and events are decoded with your ABIs and the selector index.
- Block page: previous/next navigation, fees, burnt fees, block reward, gas used against the target, extra data, internal call count, and Method, Fee and Status columns for each transaction (blocks over 200 transactions show counts only; Method is the raw selector when no ABI matches).

### Fixed

- Fresh, quiet and restarted local chains no longer produce false resets or empty-state errors.
- Pending, contract-creation and missing transactions render instead of failing, and RPC errors are shown.
- Config values that would produce invalid JSON are rejected by the container entrypoint.
