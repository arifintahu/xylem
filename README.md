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
-   **Block Explorer**: View detailed block information, including gas usage, miner details, and transaction lists.
-   **Transaction Details**: Inspect transaction status, value, and gas fees.
-   **Address Details**: Check wallet balances, transaction counts, and contract bytecode.
-   **Multi-Network Support**: Easily switch between supported networks.
-   **Global Search**: Quickly find blocks, transactions, or addresses.
-   **Gas Tracker**: Monitor current gas prices.

## Configuration

Xylem reads `/config.json` at startup. If that file is absent, not JSON, or has no valid networks, it falls back to the build-time `VITE_CHAIN_*` variables.

### 1. `config.json` (runtime, multi-chain)

Serve a `config.json` next to `index.html`. For local development copy `public/config.json.example` to `public/config.json` (gitignored).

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

`blockExplorerBaseUrl` and `artifacts` are optional.

### 2. Build-time variables (single chain fallback)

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

## Deployment

<details>
<summary><strong>Docker</strong></summary>

One image serves any chain. It is configured when the container starts, not at build time.

**Option 1: `XYLEM_*` environment variables (single chain)**

```bash
docker build -t xylem:dev .
docker run --rm -p 8080:80 \
  -e XYLEM_RPC_URL=http://localhost:8545 \
  -e XYLEM_CHAIN_ID=31337 \
  xylem:dev
```

| Variable | Required | Default |
|----------|----------|---------|
| `XYLEM_RPC_URL` | yes | |
| `XYLEM_CHAIN_ID` | yes | |
| `XYLEM_WS_URL` | no | `XYLEM_RPC_URL` with leading `http` replaced by `ws` |
| `XYLEM_CHAIN_NAME` | no | `Local <chainId>` |
| `XYLEM_CURRENCY_SYMBOL` | no | `ETH` |
| `XYLEM_CURRENCY_NAME` | no | `Ether` |
| `XYLEM_CURRENCY_DECIMALS` | no | `18` |

The RPC URL is called from the browser, not from the container. Use `http://localhost:8545`, not the compose service name.

If `XYLEM_RPC_URL` or `XYLEM_CHAIN_ID` is missing or invalid, the container logs a warning and writes no `config.json`.

**Option 2: mount a `config.json` (multi-chain)**

```bash
docker run --rm -p 8080:80 \
  -v "$PWD/config.json:/usr/share/nginx/html/config.json:ro" \
  xylem:dev
```

A mounted file wins; `XYLEM_*` variables are ignored.

**Artifacts**

Mount a directory at `/artifacts` and nginx serves it as a JSON listing at `/artifacts/`. When the directory exists and `XYLEM_*` generation is used, the generated config includes `"artifacts": { "url": "/artifacts/" }`.

```bash
docker run --rm -p 8080:80 -v "$PWD/out:/artifacts:ro" -e XYLEM_RPC_URL=... -e XYLEM_CHAIN_ID=... xylem:dev
```

The application will be available at `http://localhost:8080`.

</details>

<details>
<summary><strong>Vercel</strong></summary>

Xylem is optimized for Vercel deployment. **Vercel deployments primarily support Environment Variables configuration.**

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

To deploy manually with Nginx, you can use either method.

**Option 1: Build with Environment Variables**

```bash
# Export variables
export VITE_CHAIN_ID=1
export VITE_CHAIN_NAME="Ethereum"
# ... other variables

# Build
npm run build
```

**Option 2: Build with `config.json`**

1.  Ensure `config/config.json` exists and contains your network configuration.
2.  Build the project:
    ```bash
    npm run build
    ```

**Then serve with Nginx:**

1.  **Configure Nginx**:
    Use the provided `nginx.conf` as a template. Copy it to `/etc/nginx/sites-available/xylem` and symlink to `sites-enabled`.

2.  **Copy files**:
    Copy the contents of the `dist` folder to your Nginx root (e.g., `/var/www/xylem`).

</details>

<details>
<summary><strong>Caddy</strong></summary>

Caddy is a modern web server that is easy to configure and use. A `Caddyfile` is provided for quick deployment.

1.  **Build the project**:
    Configure your environment variables or `config.json` as described above, then run the build command:
    ```bash
    npm run build
    ```
    This command generates a `dist` folder in the project root containing the production build.

2.  **Serve with Caddy**:
    Ensure you have [Caddy installed](https://caddyserver.com/docs/install).
    
    Make sure the `Caddyfile` and the `dist` folder are in the same directory.
    
    Run the following command in that directory:
    ```bash
    caddy run
    ```
    The application will be available at `http://localhost`.

</details>

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
