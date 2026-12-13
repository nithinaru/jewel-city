#!/usr/bin/env bash
# installs deps once, starts the dev server in the background if it isn't running
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm install
npx playwright install chromium >/dev/null 2>&1 || true
if ! curl -s -o /dev/null http://localhost:3000; then
  (npm run dev > .dev.log 2>&1 &)
  for i in $(seq 1 60); do curl -s -o /dev/null http://localhost:3000 && break; sleep 1; done
fi
echo "app running at http://localhost:3000 (logs: .dev.log)"
