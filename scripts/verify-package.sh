#!/usr/bin/env bash
# Compare the workflow build to a second, independent build of the same revision.
set -euo pipefail
if (( $# > 1 )); then
  echo 'Usage: bash scripts/verify-package.sh [new-output-directory]' >&2
  exit 2
fi
revision=$(git rev-parse --verify HEAD)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/source" "$tmp/runtime"
bash scripts/package-runtime.sh > "$tmp/first.tar.gz"
git archive "$revision" | tar -xf - -C "$tmp/source"
(
  cd "$tmp/source"
  npm ci --prefer-offline --strict-peer-deps --engine-strict --no-audit --no-fund
  npm run build
  bash scripts/package-runtime.sh > "$tmp/second.tar.gz"
)
cmp "$tmp/first.tar.gz" "$tmp/second.tar.gz"
tar -xzf "$tmp/first.tar.gz" -C "$tmp/runtime"
(
  cd "$tmp/runtime"
  test -s node_modules/zod/LICENSE
  test ! -e node_modules/.package-lock.json
  test ! -e node_modules/vite
  node "$tmp/source/scripts/check-runtime-test.mjs"
  node "$tmp/source/scripts/smoke.mjs"
)
(
  cd "$tmp/source"
  node scripts/candidate-test.mjs
  node scripts/candidate.mjs create "$tmp/candidate" "$revision" "$tmp/second.tar.gz"
)
if (( $# )); then
  mkdir -m 0700 -- "$1"
  cp -- "$tmp/candidate/"* "$1/"
  node "$tmp/source/scripts/candidate.mjs" verify "$1" "$revision" "$(sha256sum "$tmp/candidate/manifest.json" | cut -d' ' -f1)"
fi
