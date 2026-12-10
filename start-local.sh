#!/usr/bin/env bash
# OncoMatrix local launcher for macOS and Linux: ./start-local.sh
set -e
cd "$(dirname "$0")"
if ! command -v bun >/dev/null 2>&1; then
  echo "Bun is not installed. Run: curl -fsSL https://bun.sh/install | bash   (then open a new terminal)"
  exit 1
fi
[ -f .env ] || cp .env.example .env
bun install
PORT="${PORT:-$(grep -E '^PORT=' .env | cut -d= -f2 | tr -d '"' || echo 3000)}"
PORT="${PORT:-3000}"
( sleep 6; (command -v open >/dev/null && open "http://localhost:$PORT") || (command -v xdg-open >/dev/null && xdg-open "http://localhost:$PORT") || true ) &
bun run local
