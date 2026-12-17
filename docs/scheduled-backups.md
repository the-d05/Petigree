# Scheduled backup and recovery

The [timer](../deploy/petigree-backup.timer) and [oneshot service](../deploy/petigree-backup.service) are optional unit files for an unprivileged systemd LXC. They have no effect in the repository. No installation, network destination, off-host transfer, trust decision or retention authorization is implied.

## Operating model

The proposed schedule is 03:15 UTC daily with up to ten minutes of jitter and a catch-up run after downtime. The service uses the petigree account, a private 0700 systemd state directory and a nonblocking flock. It needs Node at /usr/bin/node and flock at /usr/bin/flock, the same runtime and service paths as the application, local storage supporting hard links and directory fsync, and read access to the live database and SQLite sidecars. The unit uses ProtectSystem=strict. Verify read-only WAL access under the intended container policy before relying on it. Never pass the application password to this unit.

The [cycle](../scripts/backup-cycle.mjs) invokes [backup.mjs](../scripts/backup.mjs) in a new private work directory. The standalone command now rejects mismatched events, materialized records, attachment parents, sizes and hashes before linking a backup. The scheduled cycle repeats these checks on a separate recovery copy, verifies SQLite integrity and schema support, and confirms that no sessions remain. It exercises a rolled-back test write. Only a verified snapshot is linked into the archive directory. The checksum in each generated filename detects accidental changes. Independent trusted checksums and an encrypted off-host copy remain necessary for disaster recovery. A successful local copy check cannot establish that the whole service will recover on another machine.

## Retention and ownership

The default leaves every archive intact. An administrator may set PETIGREE_BACKUP_DAYS in the separate root-owned /etc/petigree/backup file after an explicit household decision. Use a positive whole number of 24-hour periods from 1 through 99999 without leading zeros. An empty or invalid configured value fails the cycle. The location defaults to /var/lib/petigree-backups, separate from /var/lib/petigree/petigree.sqlite. Keep the supplied paths aligned with StateDirectory, the application service and the lock.

Rotation runs only after successful verification and publication. It applies only to regular files in the exact generated timestamp and SHA-256 format. It preserves the new snapshot and at least one predecessor even if that exceeds the selected period. It checks the predecessor and all expired candidates for SQLite sidecars and digest mismatches before the first unlink. A failed retention step can leave a newly verified backup and old archives. Unlinks are individual filesystem operations. A crash or filesystem error during pruning can leave a partially rotated set. Ignore manual files and symlinks when counting managed archives. Do not reuse managed names for manual snapshots. No secure erasure is promised.

## Acceptance in authorized isolated staging

1. Include backup.mjs, backup-cycle.mjs and verify-ledger.mjs together with the immutable application release. Verify the two unit files with systemd-analyze verify. Inspect account, directory ownership, service sandbox, free storage, date and time, and effective timer settings. Allow space for the source, existing archives, two working copies and SQLite temporary files.
2. Run a synthetic rehearsal with automatic deletion disabled. Inspect systemctl status petigree-backup.service, journalctl -u petigree-backup.service and systemctl list-timers petigree-backup.timer. Check that missed runs and lock contention are visible. The script emits petigree_backup_verified with time and removal count, or petigree_backup_failed with time and stage and a nonzero exit. Startup, timeout, or flock failures may appear only in systemd. Connect existing monitoring to unit failures, missing recent successes and disk pressure. No external alerts are configured here.
3. Simulate a failed write in disposable staging and confirm the previous backup remains recoverable. Investigate orphan .building-* directories after interruption. Treat them as private and incomplete. Preserve evidence and never promote them as backups. Test retention on disposable archives before enabling it on any operational set.
4. Copy the verified file into a separate private recovery directory, compare its digest with an independently held checksum, and follow [the restoration drill](staging.md#e04-recovery-and-rollback-drill). Confirm session rejection, new login, ledger, care, document hashes, plans and post-snapshot removals. Keep stale devices isolated until reconciliation is complete.

## Automated evidence

Run node scripts/smoke.mjs after building. It executes [the scheduled-cycle regression](../scripts/backup-cycle-test.mjs) against a synthetic service, including corrupt event and attachment data, inconsistent materialized records, invalid configuration, private modes, symlinks, unowned names, expiry, sidecar and checksum refusals, and no automatic deletion by default. The existing fresh-service restore drill exercises the shared snapshot producer. A real timer, host restart, monitoring delivery, storage quota and off-host recovery still require isolated staging.

## Read-only monitoring probe

The runtime includes `scripts/backup-health.mjs`. Run it as the backup service account with the effective archive directory (including any administrator override):

```sh
sudo -u petigree env PETIGREE_BACKUP_DIR=/var/lib/petigree-backups \
  /usr/bin/node /opt/petigree/scripts/backup-health.mjs
```

The default maximum archive age is 36 hours, configurable using PETIGREE_BACKUP_MAX_AGE_HOURS (positive integer hours, 1–9999). Select a threshold appropriate to the actual timer schedule. Exit zero means the newest managed archive passed metadata checks; exit one means the check failed. JSON output reports status and a bounded failure reason without archive paths or household data. A metadata check is not a new SQLite verification or proof of successful timer execution.

Append `--checksum` for a full SHA-256 read of the newest archive. Schedule this less frequently than metadata checks to avoid unnecessary storage reads. A matching filename digest detects accidental corruption, not malicious replacement of both the archive and filename. Use independently held checksums and recovery drills for stronger assurance.

Monitor the systemd service result, timer activity and available storage separately. A fresh archive may exist even if retention subsequently failed. The probe does not detect that condition, missed runs within the freshness window, or off-host backup failures. A concurrent publication or cleanup can cause a transient failure; recheck after the cycle finishes before escalating. No timer, alert destination or monitoring integration is enabled by this documentation.

The probe's synthetic regression cases are included in backup-cycle-test.mjs. Verify the exact candidate's CI result before relying on the probe.

### Storage and scheduler monitoring

Set PETIGREE_BACKUP_MIN_FREE_MIB to enable a minimum available-space check (integer MiB, 1–999999999). The default is disabled. Allow space for at least the next snapshot and its separate recovery copy, expected database growth, temporary SQLite files and a safety margin. Rotation happens after publication, so do not count space from anticipated deletions. The threshold measures filesystem availability, not Proxmox thin-pool capacity, quotas or guaranteed future allocation. Monitor those separately.

On the systemd target, inspect the scheduler and last execution independently:

```sh
systemctl is-enabled petigree-backup.timer
systemctl is-active petigree-backup.timer
systemctl show petigree-backup.service -p Result -p ExecMainStatus -p ActiveState
systemctl list-timers --all petigree-backup.timer
```

An inactive oneshot service is normal after successful completion; do not use service inactivity alone as an alarm. A failed Result, disabled or inactive timer, missing expected next activation, or stale archive warrants investigation. A successful service result alone is not proof that a backup has ever run. During an active cycle, defer final outcome evaluation until it finishes. Check the journal locally for startup, lock or timeout failures; do not export raw journal contents to external monitoring systems without review. These commands are read-only and do not enable the timer or install an alerting service.
