#!/usr/bin/env bash
# Compare the workflow build to a second, independent build of the same revision.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/source" "$tmp/runtime"
bash scripts/package-runtime.sh > "$tmp/first.tar.gz"
git archive HEAD | tar -xf - -C "$tmp/source"
(
  cd "$tmp/source"
  npm ci --strict-peer-deps --engine-strict --no-audit --no-fund
  npm run build
  bash scripts/package-runtime.sh > "$tmp/second.tar.gz"
)
cmp "$tmp/first.tar.gz" "$tmp/second.tar.gz"
sha256sum "$tmp/first.tar.gz"
tar -xzf "$tmp/first.tar.gz" -C "$tmp/runtime"
(
  cd "$tmp/runtime"
  npm ci --omit=dev --strict-peer-deps --engine-strict --no-audit --no-fund
  node "$tmp/source/scripts/smoke.mjs"
)
