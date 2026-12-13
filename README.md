# Xylem

<p align="center">
  <img src="public/icon.svg" alt="Xylem icon" width="128" height="128">
</p>
<p align="center">
  <a href="https://github.com/arifintahu/xylem/stargazers"><img src="https://img.shields.io/github/stars/arifintahu/xylem" alt="GitHub stars"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License"></a>
</p>

A highly responsive, serverless EVM blockchain explorer that operates entirely in the browser.

![Xylem App Screenshot](demo.jpeg)

> **Just as xylem tissue transports nutrients directly from a plant's roots to its leaves, this application connects directly to JSON-RPC and WebSocket (WSS) endpoints, bypassing centralized indexers entirely.**

Xylem provides developers with a minimalist, clean, and unfiltered way to stream live blocks, inspect transactions, and monitor network health in real-time. It is designed as a **stateless, backendless EVM explorer**, ensuring privacy and direct interaction with the blockchain.

## Features

-   **Stateless & Backendless**: Connects directly to RPC nodes; no intermediary servers or databases.
-   **Real-time Updates**: Live streaming of blocks and transactions.
-   **Block Explorer**: Previous/next navigation, fee recipient, block reward, gas used against the target, base fee and burnt fees, extra data, and a transaction table with Method, Fee and Status columns (blocks over 200 transactions show counts only; Method is the raw selector when no ABI matches).
-   **Transaction Details**: Action summary, revert reason (custom errors, `Error(string)`, `Panic`), fee split with burnt fee, internal ETH transfers, and Logs, Internal calls, State and Raw tabs. Calls and events are decoded with mounted ABIs and a selector index. Internal calls and State need `debug_traceTransaction` (Anvil and Hardhat 3 support it; other nodes show a notice and the rest of the page still works).
-   **Address Details**: Check wallet balances, transaction counts, and contract bytecode.
-   **Multi-Network Support**: Easily switch between supported networks.
-   **Global Search**: Quickly find blocks, transactions, or addresses.
-   **Gas Tracker**: Monitor current gas prices.
-   **Local-chain ready**: Drop-in Docker image configured by env vars, with contract names from mounted Foundry/Hardhat build output.

## Use with a local chain

Run Xylem next to Anvil or a Hardhat node. The image takes its network from environment variables, so there is nothing to build.

```yaml
# examples/docker-compose.yml
services:
  anvil:
    image: ghcr.io/foundry-rs/foundry:latest
    entrypoint: ["anvil"]
    command: ["--host", "0.0.0.0", "--port", "8545"]
    ports: ["8545:8545"]
    healthcheck:
      test: ["CMD", "cast", "block-number", "--rpc-url", "http://localhost:8545"]
      interval: 2s
      timeout: 3s
      retries: 15

  xylem:
    image: ghcr.io/arifintahu/xylem:2
    ports: ["4000:80"]
    environment:
      XYLEM_RPC_URL: http://localhost:8545
      XYLEM_CHAIN_ID: "31337"
    # volumes:
    #   - ./out:/artifacts/out:ro
    #   - ./broadcast:/artifacts/broadcast:ro
    #   - ./artifacts:/artifacts/hardhat:ro
    depends_on:
      anvil: { condition: service_healthy }
```

Open `http://localhost:4000`. A single container works too:

```bash
docker run --rm -p 4000:80 \
  -e XYLEM_RPC_URL=http://localhost:8545 \
  -e XYLEM_CHAIN_ID=31337 \
  ghcr.io/arifintahu/xylem:2
```

**The RPC URL must be reachable from your browser.** Xylem calls the node from the page, not from the container. Use `http://localhost:8545`, not the compose service name (`http://anvil:8545` fails in the browser).

| Variable | Required | Default |
|----------|----------|---------|
| `XYLEM_RPC_URL` | yes | |
| `XYLEM_CHAIN_ID` | yes | |
| `XYLEM_WS_URL` | no | `XYLEM_RPC_URL` with leading `http` replaced by `ws` |
| `XYLEM_CHAIN_NAME` | no | `Local <chainId>` |
| `XYLEM_CURRENCY_SYMBOL` | no | `ETH` |
| `XYLEM_CURRENCY_NAME` | no | `Ether` |
| `XYLEM_CURRENCY_DECIMALS` | no | `18` |

If `XYLEM_RPC_URL` or `XYLEM_CHAIN_ID` is missing or invalid, the container logs a warning and writes no `config.json`. The container regenerates its own `config.json` on every start, so changing a variable and restarting (or recreating) the container updates the network. If the variables become missing or invalid, the generated file is removed and Xylem shows "No network configured".

### Contract names from build output

Mount your build output read-only and Xylem shows contract names in place of addresses, across the UI. The footer shows how many contracts were loaded, and an address page explains how its name was matched. Search also finds deployed contracts by name (from Foundry broadcast files).

| Mount point | Source |
|-------------|--------|
| `/artifacts/out` | Foundry `out/` |
| `/artifacts/broadcast` | Foundry `broadcast/` (deployed addresses) |
| `/artifacts/hardhat` | Hardhat `artifacts/` |

Mount any or all. With nothing mounted every page still works and shows raw hex. Artifacts are read by the browser from `/artifacts/`, which nginx serves as a JSON listing.

### Point your app at it

In wagmi/viem, set the chain's block explorer to Xylem:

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

Deep links:

| Page | URL |
|------|-----|
| Transaction | `http://localhost:4000/tx/<hash>` |
| Address | `http://localhost:4000/address/<address>` |
| Block | `http://localhost:4000/block/<number>` |
| A specific network (multi-chain config) | append `?chain=<chainId>`, e.g. `http://localhost:4000/tx/<hash>?chain=31337` |

Restarting the node resets the chain. Xylem notices, clears its lists and shows a notice. The header shows `Live (WS)`, `Live (polling)` or `Disconnected`.

### Mount a `config.json` (multi-chain)

```bash
docker run --rm -p 4000:80 \
  -v "$PWD/config.json:/usr/share/nginx/html/config.json:ro" \
  ghcr.io/arifintahu/xylem:2
```

A mounted file wins and `XYLEM_*` variables are ignored. The generated config adds `"artifacts": { "url": "/artifacts/" }` when `/artifacts` exists; include it yourself in a mounted file.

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

## Static deployment

Xylem is a static site. Build it and serve `dist/` from any host. Requires Node 22.12 or newer.

The app reads `/config.json` at startup. If that file is absent, not JSON, or has no valid networks, it falls back to the build-time `VITE_CHAIN_*` variables. If neither exists it shows "No network configured".

For a runtime config, put the file at `public/config.json` before building (it is gitignored), or place it next to `index.html` on the server.

### Build-time variables (single chain fallback)

Copy `.env.example` to `.env`. These are embedded in the build.

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_CHAIN_ID` | Chain ID | `11155111` |
| `VITE_CHAIN_NAME` | Display name | `Sepolia` |
| `VITE_CHAIN_RPC_URL` | HTTP JSON-RPC endpoint | `https://rpc.sepolia.org` |
| `VITE_CHAIN_WS_URL` | WebSocket endpoint | `wss://rpc.sepolia.org` |
| `VITE_CHAIN_CURRENCY_DECIMALS` | Native currency decimals | `18` |
| `VITE_CHAIN_CURRENCY_NAME` | Native currency name | `Ether` |
| `VITE_CHAIN_CURRENCY_SYMBOL` | Native currency symbol | `ETH` |
| `VITE_CHAIN_BLOCK_EXPLORER_BASE_URL` | External block explorer (optional) | `https://sepolia.etherscan.io` |

<details>
<summary><strong>Build the Docker image yourself</strong></summary>

```bash
docker build -t xylem:dev .
docker run --rm -p 4000:80 \
  -e XYLEM_RPC_URL=http://localhost:8545 \
  -e XYLEM_CHAIN_ID=31337 \
  xylem:dev
```

`public/config.json` is excluded from the build context so a local file never ends up in the image.

</details>

<details>
<summary><strong>Vercel</strong></summary>

Vercel deployments configure the network with build-time environment variables.

1.  **Install Vercel CLI**:
    ```bash
    npm i -g vercel
    ```

2.  **Deploy**:
    Set the environment variables in the Vercel Dashboard or `vercel.json` (not recommended for secrets) before deploying.
    ```bash
    vercel --env VITE_CHAIN_RPC_URL="https://..." --env VITE_CHAIN_ID=1 ...
    ```

Alternatively, push to GitHub and connect your repository to Vercel for automatic deployments. A `vercel.json` is included for configuration.

</details>

<details>
<summary><strong>Nginx</strong></summary>

1.  **Build** with `VITE_CHAIN_*` variables exported, or with `public/config.json` in place:
    ```bash
    npm run build
    ```

2.  **Configure Nginx**:
    Use the provided `nginx.conf` as a template. Copy it to `/etc/nginx/sites-available/xylem` and symlink to `sites-enabled`.

3.  **Copy files**:
    Copy the contents of the `dist` folder to your Nginx root (e.g., `/var/www/xylem`).

</details>

<details>
<summary><strong>Caddy</strong></summary>

Caddy is a modern web server that is easy to configure and use. A `Caddyfile` is provided for quick deployment.

1.  **Build the project**:
    Set `VITE_CHAIN_*` variables or place `public/config.json`, then run:
    ```bash
    npm run build
    ```
    This generates a `dist` folder in the project root.

2.  **Serve with Caddy**:
    Ensure you have [Caddy installed](https://caddyserver.com/docs/install).

    Make sure the `Caddyfile` and the `dist` folder are in the same directory.

    Run the following command in that directory:
    ```bash
    caddy run
    ```
    The application will be available at `http://localhost`.

</details>

## Upgrading from 1.x

Two breaking changes in 2.0.0:

1. **`config/config.json` is no longer read.** It was compiled in at build time. Move it to `public/config.json` (same schema), or mount it at `/usr/share/nginx/html/config.json` in the Docker image.
2. **A runtime config replaces the `VITE_*` network.** In 1.x the `VITE_CHAIN_*` network was merged with the networks from `config/config.json`. Now, if `/config.json` has at least one valid network, the `VITE_CHAIN_*` network is ignored. Add it to `config.json` if you still want it listed. With no `config.json`, `VITE_CHAIN_*` works as before.

Development also needs Node 22.12 or newer.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
