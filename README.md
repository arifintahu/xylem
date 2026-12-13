<div align="center">

<img src="public/icon.svg" alt="Xylem logo" width="96" height="96" />

# Xylem

**The EVM explorer for your local chain**

[Quick start](#quick-start) | [Configuration](#configuration) | [Contract names](#contract-names-from-build-output) | [Changelog](CHANGELOG.md) | [Releases](https://github.com/arifintahu/xylem/releases)

[![CI](https://github.com/arifintahu/xylem/actions/workflows/ci.yml/badge.svg)](https://github.com/arifintahu/xylem/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/tag/arifintahu/xylem?label=release)](https://github.com/arifintahu/xylem/releases) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

**Xylem** is a stateless, backendless EVM block explorer that runs entirely in your browser. Point
it at an Anvil or Hardhat node and every transaction hash from your app opens a page that explains
it: what was called, why it reverted, what it cost, which internal calls it made and what state it
changed, using your own contracts' ABIs. Just as xylem tissue carries water straight from the roots
to the leaves, Xylem talks straight to your node's JSON-RPC and WebSocket endpoints. There is no
indexer and no database.

<div align="center">
  <img src="docs/images/transaction.png" alt="Transaction page: decoded call, revert reason, fees" width="860" />
</div>

## Why Xylem?

Xylem is for you if you are...

- 🛠️ building a dapp against a local Anvil or Hardhat chain with no explorer to open a hash in
- 🔍 debugging a reverted transaction and want the custom error decoded, not a hex blob
- 🧩 tired of pasting calldata into a decoder by hand
- 🐳 running your stack in Docker Compose and want one more service, not one more project
- 🔒 keeping everything local: no indexer, no account, no API key
- 🌐 also running a public chain or testnet and want a light explorer you can host as static files

## Features

- ✅ Drop-in Docker image configured by environment variables, published per version tag
- ✅ Transaction page: decoded call, revert reason (custom errors, `Error(string)`, `Panic`), fee
  split into base and priority with burnt fee, internal ETH transfers, and Logs, Internal calls,
  State and Raw tabs
- ✅ Block page: previous/next, failed and internal call counts, block reward, burnt fees, gas used
  against the target, extra data, and Method, Fee and Status columns
- ✅ Contract names everywhere, from your mounted Foundry or Hardhat build output, verified against
  on-chain bytecode; EIP-1967 proxies resolve to their implementation
- ✅ Never guesses: ambiguous or unknown data is shown raw with the candidate signatures
- ✅ Live blocks and transactions over WebSocket, falling back to HTTP polling
- ✅ Notices chain restarts and clears stale data
- ✅ Search by transaction hash, block, address or deployed contract name
- ✅ Deep links (`/tx/<hash>`, `/address/<address>`, `/block/<number>`) for your app's
  `blockExplorers` setting
- ✅ Several networks in one `config.json`, switched from the header
- ✅ Works without tracing: on nodes without `debug_traceTransaction` only the Internal calls and
  State tabs show a notice
- ✅ Dark and light themes; wallet connect for balance display

<details>
<summary><strong>More screenshots</strong></summary>

<div align="center">
  <img src="docs/images/internal-calls.png" alt="Internal calls tab: decoded call tree with the failing frame" width="860" />
  <br /><br />
  <img src="docs/images/block.png" alt="Block page: fees, reward, gas and decoded transactions" width="860" />
  <br /><br />
  <img src="docs/images/dashboard.png" alt="Dashboard: live blocks and transactions" width="860" />
</div>

</details>

## Technology stack

Xylem is a [TypeScript](https://www.typescriptlang.org) single-page app built with
[React](https://react.dev) 19 and [Vite](https://vite.dev). It talks to nodes with
[viem](https://viem.sh), connects wallets with [wagmi](https://wagmi.sh), caches with
[TanStack Query](https://tanstack.com/query) and keeps live state in
[Zustand](https://zustand.docs.pmnd.rs). Styling is [Tailwind CSS](https://tailwindcss.com).
Tests run on [Vitest](https://vitest.dev) against captured Anvil and Hardhat responses.

The Docker image is [nginx](https://nginx.org) serving the static build. At start it writes
`config.json` from environment variables, and it serves mounted build output under `/artifacts/`
as a JSON listing that the browser reads.

## Quick start

Requirements: Docker. Run Xylem next to Anvil with the example compose file:

```sh
docker compose -f examples/docker-compose.yml up -d
```

Or add the service to your own compose file:

```yaml
services:
  xylem:
    image: ghcr.io/arifintahu/xylem:2
    ports: ["4000:80"]
    environment:
      XYLEM_RPC_URL: http://localhost:8545
      XYLEM_CHAIN_ID: "31337"
    volumes:
      - ./out:/artifacts/out:ro              # Foundry out/
      - ./broadcast:/artifacts/broadcast:ro  # Foundry broadcast/
```

A single container works too:

```sh
docker run --rm -p 4000:80 \
  -e XYLEM_RPC_URL=http://localhost:8545 \
  -e XYLEM_CHAIN_ID=31337 \
  ghcr.io/arifintahu/xylem:2
```

Open http://localhost:4000.

`:2` follows the latest 2.x release; pin `:2.0.0` to stay on an exact version.

**The RPC URL must be reachable from your browser.** Xylem calls the node from the page, not from
the container. Use `http://localhost:8545`, not the compose service name (`http://anvil:8545`
fails in the browser).

## Configuration

### Environment variables

| Variable                  | Default                                      | Description                    |
| ------------------------- | -------------------------------------------- | ------------------------------ |
| `XYLEM_RPC_URL`           | required                                     | HTTP JSON-RPC endpoint         |
| `XYLEM_CHAIN_ID`          | required                                     | Chain ID                       |
| `XYLEM_WS_URL`            | `XYLEM_RPC_URL` with `http` replaced by `ws` | WebSocket endpoint             |
| `XYLEM_CHAIN_NAME`        | `Local <chainId>`                            | Name shown in the header       |
| `XYLEM_CURRENCY_SYMBOL`   | `ETH`                                        | Native currency symbol         |
| `XYLEM_CURRENCY_NAME`     | `Ether`                                      | Native currency name           |
| `XYLEM_CURRENCY_DECIMALS` | `18`                                         | Native currency decimals       |

The container regenerates its `config.json` on every start, so changing a variable and restarting
the container updates the network. If a required variable is missing or invalid, the container
logs a warning, writes no `config.json`, and Xylem shows "No network configured".

### Contract names from build output

Mount your build output read-only and Xylem shows contract names in place of addresses across the
UI, and decodes calls, events and reverts with your ABIs. The footer shows how many contracts
were loaded, and an address page explains how its name was matched.

| Mount point            | Source                                    |
| ---------------------- | ----------------------------------------- |
| `/artifacts/out`       | Foundry `out/`                            |
| `/artifacts/broadcast` | Foundry `broadcast/` (deployed addresses) |
| `/artifacts/hardhat`   | Hardhat `artifacts/`                      |

Mount any or all. With nothing mounted every page still works and shows raw values.

### Point your app at it

In wagmi or viem, set the chain's block explorer to Xylem:

```ts
import { defineChain } from 'viem'

export const local = defineChain({
  id: 31337,
  name: 'Anvil',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['http://localhost:8545'] } },
  blockExplorers: { default: { name: 'Xylem', url: 'http://localhost:4000' } },
})
```

| Page                     | URL                                                    |
| ------------------------ | ------------------------------------------------------ |
| Transaction              | `http://localhost:4000/tx/<hash>`                      |
| Address                  | `http://localhost:4000/address/<address>`              |
| Block                    | `http://localhost:4000/block/<number>`                 |
| A specific network       | append `?chain=<chainId>`                              |

### Several networks: mount a `config.json`

```sh
docker run --rm -p 4000:80 \
  -v "$PWD/config.json:/usr/share/nginx/html/config.json:ro" \
  ghcr.io/arifintahu/xylem:2
```

A mounted file wins and `XYLEM_*` variables are ignored. Include `"artifacts"` yourself if you
mount build output:

```json
{
  "networks": [
    {
      "id": 1,
      "name": "Ethereum",
      "rpcUrl": "https://eth.merkle.io",
      "wsUrl": "wss://eth.merkle.io",
      "currency": { "name": "Ether", "symbol": "ETH", "decimals": 18 },
      "blockExplorerBaseUrl": "https://etherscan.io"
    }
  ],
  "artifacts": { "url": "/artifacts/" }
}
```

`blockExplorerBaseUrl` and `artifacts` are optional. See `public/config.json.example`.

### Node support

| Feature                          | Needs                                                   | Anvil | Hardhat 3 |
| -------------------------------- | ------------------------------------------------------- | ----- | --------- |
| Internal calls, nested reverts   | `debug_traceTransaction` with `callTracer`              | yes   | yes       |
| State tab                        | `debug_traceTransaction` with `prestateTracer` diff     | yes   | yes       |
| Block fees in one request        | `eth_getBlockReceipts` (else one request per tx)        | yes   | no        |
| Block internal calls in one call | `debug_traceBlockByNumber` (else one request per tx)    | yes   | no        |

Per-transaction fallbacks stop at 200 transactions per block. Other nodes get the rest of each
page and a notice where a feature is unavailable.

## Static deployment

Xylem is a static site: build it and serve `dist/` from any host. Building needs Node 22.12 or
newer.

```sh
npm ci
npm run build
```

At startup the app reads `/config.json`. If it is absent, not JSON, or has no valid networks, the
app falls back to the build-time `VITE_CHAIN_*` variables. If neither exists it shows "No network
configured". For a runtime config, place `public/config.json` before building (it is git-ignored)
or put the file next to `index.html` on the server.

<details>
<summary><strong>Build-time variables (single chain)</strong></summary>

Copy `.env.example` to `.env`. These are embedded in the build.

| Variable                             | Description                        | Example                        |
| ------------------------------------ | ---------------------------------- | ------------------------------ |
| `VITE_CHAIN_ID`                      | Chain ID                           | `11155111`                     |
| `VITE_CHAIN_NAME`                    | Display name                       | `Sepolia`                      |
| `VITE_CHAIN_RPC_URL`                 | HTTP JSON-RPC endpoint             | `https://rpc.sepolia.org`      |
| `VITE_CHAIN_WS_URL`                  | WebSocket endpoint                 | `wss://rpc.sepolia.org`        |
| `VITE_CHAIN_CURRENCY_DECIMALS`       | Native currency decimals           | `18`                           |
| `VITE_CHAIN_CURRENCY_NAME`           | Native currency name               | `Ether`                        |
| `VITE_CHAIN_CURRENCY_SYMBOL`         | Native currency symbol             | `ETH`                          |
| `VITE_CHAIN_BLOCK_EXPLORER_BASE_URL` | External block explorer (optional) | `https://sepolia.etherscan.io` |

</details>

<details>
<summary><strong>Vercel</strong></summary>

Configure the network with build-time variables in the Vercel dashboard, or:

```sh
vercel --env VITE_CHAIN_RPC_URL="https://..." --env VITE_CHAIN_ID=1 ...
```

A `vercel.json` with the SPA rewrite is included.

</details>

<details>
<summary><strong>Nginx</strong></summary>

Build, copy `dist/` to your web root (for example `/var/www/xylem`), and use the provided
`nginx.conf` as the site configuration.

</details>

<details>
<summary><strong>Caddy</strong></summary>

Build, then run `caddy run` in a directory with the provided `Caddyfile` and the `dist` folder.
Xylem is served at http://localhost.

</details>

<details>
<summary><strong>Build the Docker image yourself</strong></summary>

```sh
docker build -t xylem:dev .
docker run --rm -p 4000:80 -e XYLEM_RPC_URL=http://localhost:8545 -e XYLEM_CHAIN_ID=31337 xylem:dev
```

`.env` and `public/config.json` are excluded from the build context, so local files never end up in
the image.

</details>

### Upgrading from 1.x

1. **`config/config.json` is no longer read.** Move it to `public/config.json` (same schema), or
   mount it at `/usr/share/nginx/html/config.json` in the Docker image.
2. **A runtime config replaces the `VITE_*` network** instead of merging with it. Add that network
   to `config.json` if you still want it listed. With no `config.json`, `VITE_CHAIN_*` works as
   before.

Development needs Node 22.12 or newer.

## Development

```sh
npm ci
npm run dev        # http://localhost:5173, reads public/config.json or .env
npm test           # Vitest
npm run lint
npm run typecheck
npm run build
sh docker/test-config.sh   # container entrypoint tests
```

Tests use real responses captured from Anvil and a Hardhat 3 node under `test/fixtures/`. See
[test/fixtures/README.md](test/fixtures/README.md) to regenerate them.

## Contributing

Issues and pull requests are welcome. Use [Conventional Commits](https://www.conventionalcommits.org)
for commit messages, and run the checks above before opening a pull request.

## License

Licensed under the [MIT License](LICENSE).
