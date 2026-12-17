#!/usr/bin/env bash
# From a clean Linux production build. Write only the compressed archive to stdout.
set -euo pipefail
export LC_ALL=C
umask 022
inputs=(build server.mjs package.json package-lock.json scripts/backup.mjs scripts/backup-cycle.mjs scripts/backup-health.mjs scripts/verify-ledger.mjs scripts/check-runtime.mjs)
test -f build/index.js
if [[ -n $(find "${inputs[@]}" ! -type f ! -type d -print -quit) ]]; then
  echo 'Unexpected runtime file type' >&2
  exit 1
fi
node --input-type=module <<'JS'
import {readFileSync} from 'node:fs';
import {buildVersion} from './scripts/build-version.mjs';
const {version}=JSON.parse(readFileSync('build/client/_app/version.json','utf8'));
if(version!==buildVersion())throw Error('Application inputs changed. Rebuild before packaging.');
JS
# Never copy the builder's dependencies, npm configuration or development tools.
deps=$(mktemp -d)
trap 'rm -rf "$deps"' EXIT
cp package.json package-lock.json "$deps/"
(
  cd "$deps"
  npm ci --prefer-offline --omit=dev --ignore-scripts --strict-peer-deps --engine-strict --no-audit --no-fund
  test -s node_modules/zod/LICENSE
  if [[ -n $(find node_modules ! -type f ! -type d -print -quit) ]]; then
    echo 'Unexpected production dependency file type'
    exit 1
  fi
) >&2
tar --format=gnu --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  --mode='u=rwX,go=rX' --exclude=node_modules/.package-lock.json \
  -cf - "${inputs[@]}" -C "$deps" node_modules | gzip -n
