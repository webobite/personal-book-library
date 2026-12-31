#!/usr/bin/env bash
# Every check for this repo. Exit 0 only when all of them pass.
# Used by you, by Claude's Stop hook and by CI, so keep them all here.
set -euo pipefail
cd "$(dirname "$0")"
step() { printf '\n==> %s\n' "$*"; }

# Same checks as the main job in .github/workflows/ci.yml.
# End-to-end tests are slow, so they run only with VERIFY_E2E=1 (CI always runs them).
[ -d node_modules ] || { step "Install"; npm ci; }
step "Type-check"; npm run typecheck
step "Lint";       npm run lint
step "Unit tests"; npm test
step "Build";      npm run build
if [ "${VERIFY_E2E:-0}" = 1 ]; then step "End-to-end"; npm run test:e2e; fi

printf '\nAll checks passed.\n'
