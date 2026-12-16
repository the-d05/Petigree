# Reproducible runtime package

Start from a clean Linux checkout of the intended application revision. Use the same Node, npm, GNU tar and gzip versions for comparison. Keep operational files outside the workspace. Run as an unprivileged builder with a fresh output path outside the checkout.

```sh
set -eu
npm ci --strict-peer-deps --engine-strict --no-audit --no-fund
npm run build
bash scripts/verify-package.sh
output=$(mktemp -d)
bash scripts/package-runtime.sh > "$output/petigree.tar.gz"
sha256sum "$output/petigree.tar.gz"
```

The build version hashes application inputs instead of the clock so a repeat build keeps the same service worker cache name. The package script checks the version, uses a fixed file list with a sorted build directory, standardizes tar metadata and disables the gzip timestamp. It packages the Node build, launcher, package manifests and three backup modules. Install runtime dependencies in the extracted directory with `npm ci --omit=dev --strict-peer-deps --engine-strict`. Keep systemd units, credentials, databases and backup archives separate.

The verifier rebuilds a Git archive of HEAD, compares both compressed packages, then runs the synthetic smoke and recovery suite from the extracted package with production dependencies only. It uses disposable directories and removes them on exit. The comparison covers the current toolchain. It does not establish cross-platform equality, authenticity or provenance. An authorized operator must verify the revision and checksum independently before any future staging.
