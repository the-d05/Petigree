#!/usr/bin/env bash
# From a clean Linux production build. Write only the compressed archive to stdout.
set -euo pipefail
export LC_ALL=C
inputs=(build server.mjs package.json package-lock.json scripts/backup.mjs scripts/backup-cycle.mjs scripts/verify-ledger.mjs)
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
tar --format=gnu --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  --mode='u=rwX,go=rX' -cf - "${inputs[@]}" | gzip -n
