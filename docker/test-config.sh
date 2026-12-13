#!/bin/sh
# Tests for docker/40-xylem-config.sh. Run: sh docker/test-config.sh
DIR=$(cd "$(dirname "$0")" && pwd)
SCRIPT="$DIR/40-xylem-config.sh"
pass=0
fail=0

ok() { pass=$((pass + 1)); }
bad() { fail=$((fail + 1)); echo "FAIL: $1"; }

has() { grep -q -F -- "$2" "$1" || bad "$3: missing $2"; }

run() {
  # run <env assignments...>; sets OUT (path) and ERR (stderr file), RC
  OUT=$(mktemp -u)
  ERR=$(mktemp)
  env -i PATH="$PATH" XYLEM_CONFIG_PATH="$OUT" "$@" sh "$SCRIPT" >/dev/null 2>"$ERR"
  RC=$?
}

# minimal
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=31337
f=$fail
[ -f "$OUT" ] || bad "minimal: no file"
has "$OUT" '"id": 31337' minimal
has "$OUT" '"name": "Local 31337"' minimal
has "$OUT" '"wsUrl": "ws://localhost:8545"' minimal
has "$OUT" '"symbol": "ETH"' minimal
has "$OUT" '"decimals": 18' minimal
[ $RC -eq 0 ] || bad "minimal: exit $RC"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# https
run XYLEM_RPC_URL=https://rpc.x XYLEM_CHAIN_ID=1
f=$fail
has "$OUT" '"wsUrl": "wss://rpc.x"' https
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# explicit
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=5 XYLEM_WS_URL=ws://a \
  'XYLEM_CHAIN_NAME=My "Dev" Chain' XYLEM_CURRENCY_SYMBOL=AFRO XYLEM_CURRENCY_DECIMALS=6
f=$fail
has "$OUT" '"wsUrl": "ws://a"' explicit
has "$OUT" '"name": "My \"Dev\" Chain"' explicit
has "$OUT" '"symbol": "AFRO"' explicit
has "$OUT" '"decimals": 6' explicit
node -e "JSON.parse(require('fs').readFileSync(process.argv[1]))" "$OUT" || bad "explicit: invalid JSON"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# missing rpc
run XYLEM_CHAIN_ID=1
f=$fail
[ -e "$OUT" ] && bad "missing rpc: file written"
[ $RC -eq 0 ] || bad "missing rpc: exit $RC"
grep -q XYLEM_RPC_URL "$ERR" || bad "missing rpc: stderr lacks XYLEM_RPC_URL"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# bad chain id
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=abc
f=$fail
[ -e "$OUT" ] && bad "bad chain id: file written"
[ $RC -eq 0 ] || bad "bad chain id: exit $RC"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# mounted
OUT=$(mktemp -u)
ERR=$(mktemp)
printf '{}' > "$OUT"
env -i PATH="$PATH" XYLEM_CONFIG_PATH="$OUT" XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=1 sh "$SCRIPT" >/dev/null 2>"$ERR"
f=$fail
[ "$(cat "$OUT")" = "{}" ] || bad "mounted: file overwritten"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

echo "$pass passed"
[ $fail -eq 0 ] && [ $pass -eq 6 ]
