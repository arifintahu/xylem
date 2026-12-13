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

# tab in name
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=1 "XYLEM_CHAIN_NAME=a	b"
f=$fail
[ -e "$OUT" ] && bad "tab: file written"
[ $RC -eq 0 ] || bad "tab: exit $RC"
grep -q XYLEM_CHAIN_NAME "$ERR" || bad "tab: stderr lacks XYLEM_CHAIN_NAME"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# leading-zero chain id
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=007
f=$fail
[ -e "$OUT" ] && bad "chain id 007: file written"
[ $RC -eq 0 ] || bad "chain id 007: exit $RC"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# leading-zero decimals
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=1 XYLEM_CURRENCY_DECIMALS=06
f=$fail
[ -e "$OUT" ] && bad "decimals 06: file written"
[ $RC -eq 0 ] || bad "decimals 06: exit $RC"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# decimals 0 is valid
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=1 XYLEM_CURRENCY_DECIMALS=0
f=$fail
has "$OUT" '"decimals": 0' decimals0
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# backslash in name
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=1 'XYLEM_CHAIN_NAME=a\b'
f=$fail
has "$OUT" '"name": "a\\b"' backslash
node -e "const n=JSON.parse(require('fs').readFileSync(process.argv[1])).networks[0].name; if(n!=='a\\\\b')process.exit(1)" "$OUT" || bad "backslash: round trip"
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

# generated file + changed env -> regenerated
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=1 XYLEM_CHAIN_NAME=First
f=$fail
has "$OUT" '"name": "First"' regen-first
env -i PATH="$PATH" XYLEM_CONFIG_PATH="$OUT" XYLEM_RPC_URL=http://localhost:9999 XYLEM_CHAIN_ID=2 XYLEM_CHAIN_NAME=Second sh "$SCRIPT" >/dev/null 2>"$ERR"
has "$OUT" '"name": "Second"' regen
has "$OUT" '"rpcUrl": "http://localhost:9999"' regen
has "$OUT" '"id": 2' regen
node -e "JSON.parse(require('fs').readFileSync(process.argv[1]))" "$OUT" || bad "regen: invalid JSON"
[ $fail -eq $f ] && ok

# generated file + env removed -> file removed, warning printed
env -i PATH="$PATH" XYLEM_CONFIG_PATH="$OUT" sh "$SCRIPT" >/dev/null 2>"$ERR"
f=$fail
[ -e "$OUT" ] && bad "removed env: stale file kept"
grep -q "removed previously generated" "$ERR" || bad "removed env: no removal warning"
grep -q XYLEM_RPC_URL "$ERR" || bad "removed env: no warning"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# generated file + invalid env -> file removed
run XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=1
env -i PATH="$PATH" XYLEM_CONFIG_PATH="$OUT" XYLEM_RPC_URL=http://localhost:8545 XYLEM_CHAIN_ID=abc sh "$SCRIPT" >/dev/null 2>"$ERR"
f=$fail
[ -e "$OUT" ] && bad "invalid env: stale file kept"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

# unmarked file + env removed -> untouched
OUT=$(mktemp -u)
ERR=$(mktemp)
printf '{}' > "$OUT"
env -i PATH="$PATH" XYLEM_CONFIG_PATH="$OUT" sh "$SCRIPT" >/dev/null 2>"$ERR"
f=$fail
[ "$(cat "$OUT")" = "{}" ] || bad "unmarked, no env: file touched"
[ $fail -eq $f ] && ok
rm -f "$OUT" "$ERR"

echo "$pass passed"
[ $fail -eq 0 ]
