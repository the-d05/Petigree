# Deployment draft
Not release-ready. Use only synthetic data until validation gates pass.

Use the [verified package](runtime-package.md) and the Node version recorded in its manifest (minimum 22.17). Keep server.mjs next to the build directory, node_modules and package.json. Launch through the supplied systemd unit. Direct invocation of build/index.js omits the security headers for early framework rejections. Run under a dedicated unprivileged account. Set PETIGREE_PASSWORD to a strong unique password in a root-readable environment file, and set ORIGIN to the actual HTTPS URL. Do not expose the application over plain HTTP. For a reverse proxy on a separate container, override HOST to the private interface address and firewall the application port to the reverse proxy only. The sample service binds to loopback by default. Basic credentials are accepted only at the login endpoint. Private routes require a revocable session cookie. Login failures are throttled in memory. Configure the reverse proxy to enforce TLS, limit request bodies to 6 MiB, preserve the canonical origin and permit SSE without buffering. Do not log authorization headers or cookies.

The health endpoint reveals availability only. Back up the database using SQLite's online backup facility, not a live copy of the main database file alone. JSON export is not a complete restore mechanism. Verify recovery on a separate instance. Never commit the environment file, database or private attachments.

See implementation-gates.md for current acceptance evidence. Before live use, validate login and secure cookies through the actual HTTPS proxy, PWA installation and touch behavior on the target tablet, backup restoration and upgrade rollback.

## Service startup checks

The [unit](../deploy/petigree.service) runs [check-runtime.mjs](../scripts/check-runtime.mjs) as the dedicated service user before the server can open SQLite. Direct development launches bypass this check. Require a nonblank password, exact HTTPS origin, loopback or private IP literal for HOST, port 1 through 65535, BODY_SIZE_LIMIT=6M and no socket override. A canonical origin omits the default port. A private bind still requires a firewall and a trusted proxy.

PETIGREE_DB must be an absolute canonical path in an accessible service-owned directory with mode 0700. The unit sets StateDirectoryMode=0700 and UMask=0077. Existing database and SQLite sidecars must be individually owned by that user, accessible, regular single-link files with mode 0600. The check inspects metadata only and reports the failing field without its value. A first start may have no database. If there are orphaned sidecars or any storage failure, preserve all files together and investigate in isolation before retrying. Never delete journals to force startup. Confirm the intended database and revision after each restart.

## Retention and recovery
Keep live SQLite and backups accessible only to the service account and authorized administrators. Document deletion removes the active application copy and records the reason; previous backups and SQLite storage pages may retain recoverable bytes. Select a household backup retention period before deployment; do not promise secure erasure from ordinary deletion. Rotate old backups according to that policy and test restoration separately. A trusted offline tablet retains a feeding-only snapshot for up to 12 hours; revoke sessions and clear local browser data if the device is lost.

### Candidate recovery and privacy safeguards

New snapshots created with scripts/backup.mjs exclude session records. Verify a prior cookie fails and authenticate again during an isolated restore. Older snapshots may include sessions. Rotate the restored password before use. Never restore over a running instance. Keep the original database and its sidecars intact until verification completes. Restore into a fresh private directory, check schema compatibility, record counts, sample attachments by hash and prior plan identity. Review removals made after the snapshot before allowing clients to reconnect. Retain or retire backups under the approved household policy.

Settings retention defaults to no expiry. A period sets a review cutoff. It does not schedule deletion. Bulk review excludes reminders and includes all corrections and documents for eligible records. Confirmation expires after five minutes or a change to the selection state. Individual removal can include a reminder. Existing backups, downloaded exports and other devices require separate handling. Only identifiers, time and counts remain in the removal audit.

### Whole feeding history removal
Use the separate Settings feeding privacy review only after all devices have synchronized. Removal clears feeding events, current servings, completeness marks and derived plan snapshots atomically, leaving product settings and care records intact. The monotonic revision and new random generation prevent older pending entries from being replayed. Other disconnected devices can still hold private local data; clear browser site data on each device, and review backups and exported files separately. Do not restore an older backup directly over an erased live history. Before reconnecting clients, reconcile the removal audit against the restored contents and clear old browser queues/snapshots; restore testing must take place in isolation. SQLite application deletion is not a guarantee of physical media sanitization.

### Synthetic HTTPS regression
After building, run `node scripts/https-smoke.mjs` on a test machine with OpenSSL. It creates a disposable certificate, local HTTPS streaming proxy and synthetic application database, verifies the HTTPS cookie and origin contract, limits body size and confirms a revoked session stops receiving event-stream revisions. It does not change a reverse proxy or systemd unit, and does not establish the real household proxy configuration. Never use the temporary test certificate in production.

## Candidate handoff
See [the pinned application and CI evidence](release-candidate.md) and [Proxmox staging and rollback](staging.md). Use a new backup filename each time on a private local filesystem supporting hard links. No deployment or production data use until external gates and authorization are resolved. Do not copy node_modules from CI; build with the committed lock and install production-only dependencies for runtime.

See [scheduled backups](scheduled-backups.md) for the optional unprivileged service and timer, verification, retention and failure handling. Automatic deletion defaults to disabled.
