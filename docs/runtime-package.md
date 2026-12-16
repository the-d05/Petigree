# Reproducible runtime package

## Select a candidate

Use a successful push to [development/domain-foundation](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation). Require **all three jobs** on the same commit. The validate job can finish while the other browsers are still running. Its `petigree-candidate-<full commit>` artifact has a 14 day retention request. It contains the runtime archive, three separate systemd templates and a manifest. No installation, service activation or deployment takes place.

Copy the full commit from the run and the **Petigree manifest SHA-256** value from its package comparison step independently of the download. Unzip into an empty directory on a trusted build host. Use the verifier in a trusted checkout of that revision before extracting the inner tarball. With BUNDLE pointing to that directory, COMMIT and MANIFEST_SHA256 set to those independently obtained values, run the following.

```sh
set -eu
test "$(git rev-parse HEAD)" = "$COMMIT"
node scripts/candidate.mjs verify "$BUNDLE" "$COMMIT" "$MANIFEST_SHA256"
```

Reject extra or missing files, links, a different revision or any checksum failure. Recheck after transfer. The manifest records the builder's Node version, platform, architecture, worker version, lockfile digest and individual SHA-256 values. Its checksum detects substitution relative to the trusted log. It provides no independent signature or protection against a compromised builder.

## Rebuild locally

Use a fresh checkout of the approved revision, an unprivileged Linux builder and matching Node, npm, GNU tar and gzip versions. Keep operational files outside the checkout. The builder needs registry access or a populated npm cache. Preserve the printed manifest checksum separately with the build evidence. A local rebuild has its own evidence and requires separate verification if the hosted artifact expired.

```sh
set -eu
npm ci --strict-peer-deps --engine-strict --no-audit --no-fund
npm run build
output=$(mktemp -d)
bash scripts/verify-package.sh "$output/candidate"
```

The verifier rebuilds a Git archive of HEAD, compares the compressed bytes, then runs the service startup, crash recovery, backup and restore checks from the extracted runtime. Candidate tests cover modified and missing files, extra hidden files, symlinks, mismatched revisions and replaced manifests. The optional output directory must be new. Omitting it leaves no bundle.

The package script checks the application input hash against the worker version and uses sorted entries, fixed tar metadata and timestamp-free gzip. It includes the build, secure launcher, package manifests, backup and verification modules and startup check. A separate locked production install with lifecycle scripts disabled supplies Zod and its license. The builder's development dependencies and npm configuration stay outside the archive. Changes to production dependencies require reviewing install scripts, native code, licenses and platform compatibility again.

## Target boundary

The target needs the qualified Node runtime and system tools. It needs no npm installation step or registry connection. Keep the release read-only to the service account. Keep credentials, SQLite files and backups outside it. The separate [staging protocol](staging.md) requires authorization and a synthetic trial before any household decision.
