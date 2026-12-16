# Proxmox staging and household acceptance

This is a proposed rehearsal. No infrastructure change is authorized. Use only synthetic records and separate browser profiles. Record each result as pass, fail or blocked with UTC time, operator, commit, Node version, device, OS, browser, expected and observed outcome and a redacted evidence reference. Keep passwords, cookies, exports and snapshots outside Git.

## E01. Isolated build and routing

1. After authorization, allocate an unused CT ID, private IP and internal HTTPS hostname distinct from any live origin. Use a new unprivileged Linux LXC with systemd, local SQLite storage and no production mounts, credentials, port forwarding or public DNS route. Record CT ID, storage, firewall rules and reverse proxy configuration before changes. Use a separate disposable recovery CT or equivalent isolated test machine. Never clone household state for this drill.
2. Pin the application commit in [release-candidate.md](release-candidate.md). Verify git rev-parse HEAD and the Actions run head match. On a clean Linux build host with Node 22.24.0 run the following as a non-root builder in the checkout.

```sh
set -eu
npm ci --strict-peer-deps --engine-strict --no-audit --no-fund
npm run check
npm test
npm run build
npm audit
bash scripts/verify-package.sh
node scripts/https-smoke.mjs
```

3. Use the [verified runtime package](runtime-package.md). Keep an immutable release directory per SHA. Transfer build/, server.mjs, scripts/backup.mjs, scripts/backup-cycle.mjs, scripts/verify-ledger.mjs, package.json and package-lock.json. Install runtime dependencies with npm ci --omit=dev --strict-peer-deps --engine-strict in that directory. Keep the release read-only to the petigree service account. Point /opt/petigree to it. Keep the previous release available. Verify /usr/bin/node is the qualified version. Review [the unit](../deploy/petigree.service) with systemd-analyze verify before installing it in staging. Set StateDirectoryMode=0700 in a service override. Create a root-only /etc/petigree/environment (0600) with a unique PETIGREE_PASSWORD and ORIGIN equal to the exact HTTPS origin without trailing slash.
4. For a separate Nginx Proxy Manager CT, restrict TCP 3000 to the proxy IP before setting HOST to the staging CT private address in the environment file. Keep the backend on an isolated trusted link. Use a trusted certificate, preserve Host, disable caching and proxy buffering, set client_max_body_size 6m and a streaming read timeout longer than the heartbeat. Disable request body, cookie and authorization logging. Route only the staging host. Start the staged service after daemon reload.
5. Require HTTPS /api/health to return 200 and status ok, unauthenticated /api/ledger 401, HTTP redirect or refusal, and direct backend refusal from a tablet. Verify login issues Secure, HttpOnly, SameSite=Strict. Require wrong-origin authenticated writes to return 403 and oversized authenticated requests 413 without mutation. Confirm two clients see updates without refreshing and logout terminates private access. Restart the staged unit and verify the saved ledger and plan. Inspect journal and proxy logs for synthetic note or credential leakage. Any discrepancy blocks promotion.

## E02 and E03. Household protocol

Use the actual tablet and a second client with synthetic profiles. Follow [the device checklist](release-candidate.md#external-acceptance-protocol). Confirm A05.04 by installing from HTTPS, closing browser windows, launching from the OS icon in standalone mode and reopening offline within the trusted interval. Queue one feeding, reconnect and verify exactly one event on both clients. For F03.07 record actual spoken feedback for every eighth, busy state, cancellation and focus restoration. Test portrait scrolling and one-handed use. Fail on unintended saves, trapped focus, duplicate entries or missing announcements.

Record dry and wet offers across midnight. Reconcile a partial serving, correct a treat, log medication and care with a synthetic file, then compare history, plan, report and export. Require prior dry remainder counted once and observed intake separate. Compare household label version, units, portion measurements and approved reference range with the configured values privately. Record discrepancies without committing household details. No clinical recommendation is implied.

## E04. Recovery and rollback drill

1. On staging only, synchronize clients, freeze writes and record time, revision, generation, event and care counts, plan ID, attachment SHA-256 and outstanding deletion audit. Record the previous application SHA and schema version. Before upgrade, capture a matched snapshot using the qualified backup script as petigree in a private local directory supporting hard links. Use an unused filename each time. Keep an encrypted copy and independent trusted checksum off the CT. A CT snapshot alone does not establish recoverability.

```sh
set -eu
umask 077
cd /opt/petigree
dir=$(mktemp -d /var/lib/petigree/drill.XXXXXXXX)
export PETIGREE_DB=/var/lib/petigree/petigree.sqlite
node scripts/backup.mjs "$dir/before.sqlite"
(cd "$dir" && sha256sum before.sqlite > before.sha256 && sha256sum -c before.sha256)
```

2. In the isolated recovery environment verify the transferred archive against the independently retained digest. Make a writable copy in a new empty 0700 directory. Never open the archive in the app. With sqlite3 on the copy, require PRAGMA integrity_check to return ok, PRAGMA foreign_key_check no rows, PRAGMA user_version the expected compatible version and SELECT count(*) FROM settings WHERE key='sessions' zero. Reject mismatches. Use a new password and separate origin. Point PETIGREE_DB only at the copy. Require old cookie rejection, fresh login, matching recorded values, readable attachment with identical digest, and a successful restart. Verify the original archive digest again.
3. Rehearse a synthetic removal after the snapshot. Isolate old queues. Show that an earlier restore can reintroduce the removed item. Compare with the newer audit and reconcile removals before reconnecting any client. If the audit is unavailable or ambiguous, keep recovery isolated. Review offline device trust, expiry, approved backup duration, off-host copies, exports and snapshot disposal with the owner.
4. Trigger rollback on migration failure, privacy failure, missing data, failed restart or count/hash mismatch. Disable the staging proxy route, stop the service, preserve failed files with WAL and SHM, and record post-snapshot writes. Switch the release link back to the prior SHA and configure a fresh copy of its matched pre-upgrade database. Never run an older binary on a migrated database. Repeat step 2 and E01 before restoring staging access. Reconcile later writes and deletions explicitly. Do not reconnect stale clients. Record elapsed recovery time and potential lost-write interval against owner-approved limits.
5. Leave staging isolated if any check fails. Retain redacted evidence and retire disposable resources only with authorization. Promotion requires all gates, explicit approval and a separately authorized deployment window.

The optional [scheduled backup rehearsal](scheduled-backups.md) requires separate unit checks, synthetic failure testing and a retention decision before any operational rotation.
