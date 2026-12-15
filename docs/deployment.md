# Deployment draft
Not release-ready. Use only synthetic data until validation gates pass.

Node 22.13+ is required for node:sqlite. Build with npm ci and npm run build using the committed reviewed lockfile. Run under a dedicated unprivileged account. Set PETIGREE_PASSWORD to a strong unique password in a root-readable environment file, and set ORIGIN to the actual HTTPS URL. Do not expose the application over plain HTTP. For a reverse proxy on a separate container, override HOST to the private interface address and firewall the application port to the reverse proxy only. The sample service binds to loopback by default. Basic credentials are accepted only at the login endpoint. Private routes require a revocable session cookie. Login failures are throttled in memory. Configure the reverse proxy to enforce TLS, limit request bodies to 6 MiB, preserve the canonical origin and permit SSE without buffering. Do not log authorization headers or cookies.

The health endpoint reveals availability only. Back up the database using SQLite's online backup facility, not a live copy of the main database file alone. JSON export is not a complete restore mechanism. Verify recovery on a separate instance. Never commit the environment file, database or private attachments.

See implementation-gates.md for current acceptance evidence. Before live use, validate login and secure cookies through the actual HTTPS proxy, PWA installation and touch behavior on the target tablet, backup restoration and upgrade rollback.

## Retention and recovery
Keep live SQLite and backups accessible only to the service account and authorized administrators. Document deletion removes the active application copy and records the reason; previous backups and SQLite storage pages may retain recoverable bytes. Select a household backup retention period before deployment; do not promise secure erasure from ordinary deletion. Rotate old backups according to that policy and test restoration separately. A trusted offline tablet retains a feeding-only snapshot for up to 12 hours; revoke sessions and clear local browser data if the device is lost.

### Candidate recovery and privacy safeguards

New snapshots created with scripts/backup.mjs exclude session records. Verify a prior cookie fails and authenticate again during an isolated restore. Older snapshots may include sessions. Rotate the restored password before use. Never restore over a running instance. Keep the original database and its sidecars intact until verification completes. Restore into a fresh private directory, check schema compatibility, record counts, sample attachments by hash and prior plan identity. Review removals made after the snapshot before allowing clients to reconnect. Retain or retire backups under the approved household policy.

Settings retention defaults to no expiry. A period sets a review cutoff. It does not schedule deletion. Bulk review excludes reminders and includes all corrections and documents for eligible records. Confirmation expires after five minutes or a change to the selection state. Individual removal can include a reminder. Existing backups, downloaded exports and other devices require separate handling. Only identifiers, time and counts remain in the removal audit.
