# SQLite startup and crash recovery

The service uses one SQLite file and a write-ahead log (WAL). The schema stays at version 1. The [startup code](../src/lib/server/database.ts) takes a write transaction before inspecting the schema version. Only an empty version-zero database gets new tables and a new empty ledger. A populated unversioned database must have the expected columns in order, primary keys, unique event identity and one ledger header. Before setting version 1 it also passes the [shared ledger verifier](../scripts/verify-ledger.mjs) used by scheduled recovery. The verifier matches log entries to the snapshot, checks revision continuity after any reset and replays before/after changes. It does not recalculate domain rules or validate every private setting.

Version 1 startup checks layout and header without full JSON replay. Unsupported versions and incomplete layouts fail before requesting WAL mode. The service requests FULL synchronous writes. Preserve the entire database and sidecars if startup fails. Investigate a private copy and compare against an independently verified backup. Do not zero user_version or delete a WAL file as a repair. Version 1 startup is not a substitute for scheduled integrity and recovery checks.

## Synthetic evidence

- Run `npm test` for populated migration, subsequent reversal and refusal cases. The refusal fixtures compare database bytes before and after, including changed or absent event data, an incomplete layout, absent event uniqueness and unsupported versions.
- After a production build run `node scripts/smoke.mjs` on Linux. It uses a temporary database, terminates its own test service after an acknowledged and retried feeding event, and kills a second SQLite writer after its uncommitted changes have increased WAL size. The restarted application must accept the existing active session, reject a previously revoked session, return the committed ledger and handle an identical retry without a new event. It then continues through export, reversal, backup verification and isolated restore.

The second process writes SQL directly to test recovery from an incomplete transaction. These drills do not simulate host power loss, a faulty storage controller, quota exhaustion, target LXC restart or off-host disaster recovery. Future schema upgrades still require a tested migration and recovery path.
