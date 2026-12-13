#!/bin/sh
# Regenerate the fixtures for one toolchain against a FRESH node (chain starts empty).
#   regenerate.sh anvil  <port> [outdir]   node: `anvil --port <port>`
#   regenerate.sh hardhat <port> [outdir]  node: `npx hardhat node --port <port>` (run in hardhat-sample)
# outdir defaults to this directory; files go to <outdir>/rpc and <outdir>/artifacts.
set -eu
TOOL=${1:?usage: regenerate.sh anvil|hardhat <port> [outdir]}
PORT=${2:?usage: regenerate.sh anvil|hardhat <port> [outdir]}
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=${3:-$HERE}
URL=http://localhost:$PORT
PK=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 # public test key, account #0
ORA=0x5fbdb2315678afecb367f032d93f642f64180aa3
VAU=0xe7f1725e7734ce288f8367e1bb143e90bb3f0512
ASSET=0x00000000000000000000000000000000000000a1
mkdir -p "$OUT/rpc"

# save <file> <method> <params-json>: write the JSON-RPC result, or the error object to <file>-error.json
save() {
  node -e '
const [url, file, method, params] = process.argv.slice(1)
fetch(url, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: JSON.parse(params) }) })
  .then(r => r.json()).then(j => {
    const f = j.error ? file.replace(/\.json$/, "-error.json") : file
    require("fs").writeFileSync(f, JSON.stringify(j.error || j.result, null, 2) + "\n")
    console.log(method, j.error ? "ERROR" : "ok", "->", f)
  })' "$URL" "$@"
}
field() { node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).$1"; }

if [ "$TOOL" = anvil ]; then
  cd "$HERE/foundry-sample"
  forge build
  forge script script/Deploy.s.sol --rpc-url "$URL" --private-key "$PK" --broadcast
  mkdir -p "$OUT/artifacts/out" "$OUT/artifacts/broadcast/Deploy.s.sol/31337"
  cp -r out/Oracle.sol out/Vault.sol "$OUT/artifacts/out/"
  cp broadcast/Deploy.s.sol/31337/run-latest.json "$OUT/artifacts/broadcast/Deploy.s.sol/31337/"
  P=anvil
  DEP=$(cast send "$VAU" "deposit()" --value 1ether --private-key "$PK" --rpc-url "$URL" --json | field transactionHash)
  cast send "$ORA" "setPrice(address,uint256)" "$ASSET" 2 --private-key "$PK" --rpc-url "$URL" --json >/dev/null
  BOR=$(cast send "$VAU" "borrow(address,uint256)" "$ASSET" 1000000000000000000 --gas-limit 300000 \
    --private-key "$PK" --rpc-url "$URL" --json | field transactionHash)
else
  cd "$HERE/hardhat-sample"
  [ -d node_modules ] || npm install
  npm run build
  mkdir -p "$OUT/artifacts/hardhat/contracts/Oracle.sol" "$OUT/artifacts/hardhat/contracts/Vault.sol"
  cp artifacts/contracts/Oracle.sol/Oracle.json "$OUT/artifacts/hardhat/contracts/Oracle.sol/"
  cp artifacts/contracts/Vault.sol/Vault.json "$OUT/artifacts/hardhat/contracts/Vault.sol/"
  P=hardhat
  # cast cannot estimate gas against Hardhat 3 (duplicate `data` field), so every send sets --gas-limit.
  OB=$(node -pe "require('./artifacts/contracts/Oracle.sol/Oracle.json').bytecode")
  VB=$(node -pe "require('./artifacts/contracts/Vault.sol/Vault.json').bytecode")
  cast send --gas-limit 1000000 --private-key "$PK" --rpc-url "$URL" --json --create "$OB" >/dev/null
  ARGS=$(cast abi-encode "constructor(address)" "$ORA")
  cast send --gas-limit 1000000 --private-key "$PK" --rpc-url "$URL" --json --create "$VB${ARGS#0x}" >/dev/null
  DEP=$(cast send --gas-limit 300000 "$VAU" "deposit()" --value 1ether --private-key "$PK" --rpc-url "$URL" --json | field transactionHash)
  cast send --gas-limit 300000 "$ORA" "setPrice(address,uint256)" "$ASSET" 2 --private-key "$PK" --rpc-url "$URL" --json >/dev/null
  # The node rejects the reverting send (error, no hash) but still mines it; read the hash from the latest block.
  cast send --gas-limit 300000 "$VAU" "borrow(address,uint256)" "$ASSET" 1000000000000000000 \
    --private-key "$PK" --rpc-url "$URL" --json >/dev/null 2>&1 || true
  BOR=$(cast block latest --rpc-url "$URL" --json | field "transactions[0]")
fi

save "$OUT/rpc/$P-code-oracle.json" eth_getCode "[\"$ORA\",\"latest\"]"
save "$OUT/rpc/$P-code-vault.json" eth_getCode "[\"$VAU\",\"latest\"]"
for K in deposit borrow; do
  if [ $K = deposit ]; then H=$DEP; else H=$BOR; fi
  save "$OUT/rpc/$P-$K-tx.json" eth_getTransactionByHash "[\"$H\"]"
  save "$OUT/rpc/$P-$K-receipt.json" eth_getTransactionReceipt "[\"$H\"]"
  save "$OUT/rpc/$P-$K-calltracer.json" debug_traceTransaction "[\"$H\",{\"tracer\":\"callTracer\"}]"
  if [ $P = anvil ]; then
    save "$OUT/rpc/$P-$K-parity.json" trace_transaction "[\"$H\"]"
  else
    save "$OUT/rpc/$P-$K-trace.json" debug_traceTransaction "[\"$H\"]"
    [ $K = borrow ] && save "$OUT/rpc/$P-$K-parity.json" trace_transaction "[\"$H\"]"
  fi
done

# State diffs per transaction, and block-level responses for the borrow block (block 5).
for K in deposit borrow; do
  if [ $K = deposit ]; then H=$DEP; else H=$BOR; fi
  save "$OUT/rpc/$P-$K-prestate-diff.json" debug_traceTransaction "[\"$H\",{\"tracer\":\"prestateTracer\",\"tracerConfig\":{\"diffMode\":true}}]"
done
save "$OUT/rpc/$P-block5.json" eth_getBlockByNumber '["0x5",true]'
save "$OUT/rpc/$P-block5-receipts.json" eth_getBlockReceipts '["0x5"]'
save "$OUT/rpc/$P-block5-calltracer.json" debug_traceBlockByNumber '["0x5",{"tracer":"callTracer"}]'
