#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${QA_COMPOSE_PROJECT:=trading-simulator-qa}"
: "${JWT_SECRET:=qa-only-$(openssl rand -hex 32)}"
case "$QA_COMPOSE_PROJECT" in
  trading-simulator-qa|trading-simulator-qa-*) ;;
  *) echo 'Use a Compose project name prefixed with trading-simulator-qa' >&2; exit 2 ;;
esac
export JWT_SECRET
compose=(docker compose -p "$QA_COMPOSE_PROJECT" -f compose.yaml -f qa/compose.qa.yaml)
wait_for_stack() {
  local frontend=${QA_BASE_URL:-http://localhost:5173}
  local api=${QA_API_URL:-http://127.0.0.1:5000}
  for ((attempt=1; attempt<=90; attempt++)); do
    if curl -fsS --max-time 2 "${frontend%/}/login" >/dev/null &&
      curl -fsS --max-time 2 "${api%/}/api/health" |
        node -e 'let s=""; process.stdin.on("data", c => s+=c); process.stdin.on("end", () => {try { const {database,market}=JSON.parse(s); process.exit(database === "READY" && market.quotes.some(q => q.symbol === "BTCUSDT" && q.status === "LIVE" && q.ask === "40000" && q.bid === "39990") ? 0 : 1); } catch { process.exit(1); }});'
    then
      return 0
    fi
    sleep 2
  done
  echo 'QA stack did not become ready' >&2
  return 1
}

case "${1:-}" in
  up)
    "${compose[@]}" up --build -d
    wait_for_stack
    ;;
  check) wait_for_stack ;;
  logs) "${compose[@]}" logs --no-color ;;
  down) "${compose[@]}" down --volumes --remove-orphans ;;
  *) echo "Usage: $0 up|check|logs|down" >&2; exit 2 ;;
esac
