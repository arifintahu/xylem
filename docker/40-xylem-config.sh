#!/bin/sh
# Writes config.json from XYLEM_* env vars at container start.
# Runs from nginx's /docker-entrypoint.d/.

TARGET="${XYLEM_CONFIG_PATH:-/usr/share/nginx/html/config.json}"

MARKER="xylem-entrypoint"
GENERATED=0

# Every warn is followed by exit: a file this script wrote earlier is stale
# then, so remove it and let the app show "No network configured".
warn() {
  echo "xylem: $*" >&2
  if [ "$GENERATED" = 1 ] && rm -f "$TARGET"; then
    echo "xylem: removed previously generated $TARGET" >&2
  fi
}

if [ -e "$TARGET" ]; then
  if grep -q "\"_generatedBy\": \"$MARKER\"" "$TARGET" 2>/dev/null; then
    GENERATED=1
  else
    echo "xylem: config.json mounted, leaving it"
    exit 0
  fi
fi

if [ -z "$XYLEM_RPC_URL" ]; then
  warn "XYLEM_RPC_URL is not set; not writing config.json"
  exit 0
fi
if [ -z "$XYLEM_CHAIN_ID" ]; then
  warn "XYLEM_CHAIN_ID is not set; not writing config.json"
  exit 0
fi

# Positive integer, no leading zero (a leading zero is invalid JSON).
case "$XYLEM_CHAIN_ID" in
  0*|*[!0-9]*) warn "XYLEM_CHAIN_ID must be a positive integer without leading zeros, got '$XYLEM_CHAIN_ID'; not writing config.json"; exit 0 ;;
esac

# Integer; "0" allowed, other leading zeros are not.
DECIMALS="${XYLEM_CURRENCY_DECIMALS:-18}"
case "$DECIMALS" in
  0) ;;
  ''|0*|*[!0-9]*) warn "XYLEM_CURRENCY_DECIMALS must be an integer without leading zeros, got '$DECIMALS'; not writing config.json"; exit 0 ;;
esac

# Control characters (tab, newline, ...) would make the JSON invalid.
# The trailing x keeps $(...) from stripping a final newline.
nocntrl() {
  [ "$(printf '%sx' "$2" | tr -d '[:cntrl:]')" = "${2}x" ] && return 0
  warn "$1 contains a control character; not writing config.json"
  return 1
}
nocntrl XYLEM_RPC_URL "$XYLEM_RPC_URL" || exit 0
nocntrl XYLEM_WS_URL "$XYLEM_WS_URL" || exit 0
nocntrl XYLEM_CHAIN_NAME "$XYLEM_CHAIN_NAME" || exit 0
nocntrl XYLEM_CURRENCY_NAME "$XYLEM_CURRENCY_NAME" || exit 0
nocntrl XYLEM_CURRENCY_SYMBOL "$XYLEM_CURRENCY_SYMBOL" || exit 0

if [ -n "$XYLEM_WS_URL" ]; then
  WS_URL="$XYLEM_WS_URL"
else
  case "$XYLEM_RPC_URL" in
    http*) WS_URL="ws${XYLEM_RPC_URL#http}" ;;
    *) WS_URL="$XYLEM_RPC_URL" ;;
  esac
fi

# Escape backslash first, then double quote.
esc() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

NAME=$(esc "${XYLEM_CHAIN_NAME:-Local $XYLEM_CHAIN_ID}")
CUR_NAME=$(esc "${XYLEM_CURRENCY_NAME:-Ether}")
SYMBOL=$(esc "${XYLEM_CURRENCY_SYMBOL:-ETH}")
RPC=$(esc "$XYLEM_RPC_URL")
WS=$(esc "$WS_URL")

ARTIFACTS=""
if [ -d /artifacts ]; then
  ARTIFACTS=',
  "artifacts": { "url": "/artifacts/" }'
fi

if ! cat > "$TARGET" <<JSON
{
  "_generatedBy": "$MARKER",
  "networks": [
    {
      "id": $XYLEM_CHAIN_ID,
      "name": "$NAME",
      "rpcUrl": "$RPC",
      "wsUrl": "$WS",
      "currency": { "name": "$CUR_NAME", "symbol": "$SYMBOL", "decimals": $DECIMALS }
    }
  ]$ARTIFACTS
}
JSON
then
  warn "could not write $TARGET"
  exit 0
fi
echo "xylem: wrote $TARGET"
