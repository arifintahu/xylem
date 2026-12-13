#!/bin/sh
# Writes config.json from XYLEM_* env vars at container start.
# Runs from nginx's /docker-entrypoint.d/.

TARGET="${XYLEM_CONFIG_PATH:-/usr/share/nginx/html/config.json}"

warn() { echo "xylem: $*" >&2; }

if [ -e "$TARGET" ]; then
  echo "xylem: config.json mounted, leaving it"
  exit 0
fi

if [ -z "$XYLEM_RPC_URL" ]; then
  warn "XYLEM_RPC_URL is not set; not writing config.json"
  exit 0
fi
if [ -z "$XYLEM_CHAIN_ID" ]; then
  warn "XYLEM_CHAIN_ID is not set; not writing config.json"
  exit 0
fi

case "$XYLEM_CHAIN_ID" in
  *[!0-9]*) warn "XYLEM_CHAIN_ID must be a number, got '$XYLEM_CHAIN_ID'; not writing config.json"; exit 0 ;;
esac

DECIMALS="${XYLEM_CURRENCY_DECIMALS:-18}"
case "$DECIMALS" in
  ''|*[!0-9]*) warn "XYLEM_CURRENCY_DECIMALS must be a number, got '$DECIMALS'; not writing config.json"; exit 0 ;;
esac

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

cat > "$TARGET" <<JSON
{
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
echo "xylem: wrote $TARGET"
