# Shared tablet Journal review, December 16, 2026

The [5eef97e workflow](https://github.com/the-d05/Petigree/actions/runs/49922458012) passed validation, Firefox and WebKit. Its package predates [offline confirmation ordering](household-sync.md#journal-confirmations-on-a-shared-tablet). The new merge tests exercise both arrival orders, a later feeding change and a settings change. The browser scenario reads the trusted IndexedDB copy after each Journal decision. Check the branch workflow for this revision before trial use. Physical offline launch and restore reconciliation remain open.

# Past log review and plan continuity, December 16, 2026

The preceding [5a97978](https://github.com/the-d05/Petigree/commit/5a979788d61450d0527b46a6f29e5f10de9e1065) passed [all three jobs](https://github.com/the-d05/Petigree/actions/runs/49920461340). Two new tests reproduced a stale confirmation succeeding after a correction and a server plan retaining portions from a superseded settings revision. Both pass with the [updated history checks](household-sync.md#review-a-past-log-on-two-devices) and version 7 plan inputs. Existing archives are preserved.

Local Node 24.24.0 validation passed 185 unit tests, type and worker checks, build, synthetic restart, backup and restore, and HTTPS regression. Confirm the browser race and package on the current [Actions run](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation). [Readiness](development-status.md) is tracked by demonstrated workflows and the remaining external decisions. The previously distributed package predates these fixes.

The [first hosted race test](https://github.com/the-d05/Petigree/actions/runs/49921988963) passed Firefox but saw a 200 in WebKit without establishing the peer write. The revised test pauses the first request before network routing and verifies both clients used the same revision, the peer received a new revision and the stale request received 409. The service worker remains enabled. Confirm all three jobs before using the replacement bundle.

# Preserve offline work across delayed review and opt-in, December 16, 2026

[dd2775f](https://github.com/the-d05/Petigree/commit/dd2775f1956604ecef4c1697907128e0daf6acb3) passed [all three jobs](https://github.com/the-d05/Petigree/actions/runs/49918554845). Its trial package predates the [review and opt-in fixes](household-sync.md#expiry-during-a-discard-decision). Expiry during a confirmed review could previously allow local deletion after access ended. A late opt-in could also overwrite newer trusted data in another tab.

Local Node 24.24.0 checks passed with 178 unit tests, type and worker checks, production build, forced restart, synthetic backup and restore, and HTTPS regression. Check [hosted validation](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) for the transaction-abort browser test and reproducibility on this revision. No schema, deployment, credential or artwork changes. The [remaining acceptance work](completion-backlog.md) still includes the actual tablet, proxy, storage and household decisions.

# Offline-file qualification and placeholder approval, December 16, 2026

[Application revision d6249d0](https://github.com/the-d05/Petigree/commit/d6249d019b05460462e12e71300dca510f80b081) passed [all three hosted jobs](https://github.com/the-d05/Petigree/actions/runs/49917860042), including 172 unit tests, the reproducible runtime comparison, synthetic HTTPS, Chromium (including the gateway repair and credential assertions), Firefox and WebKit. The candidate package was retained. The [acceptance matrix](acceptance.csv) records 176 tested mandatory criteria of 184, plus A09.03 upon successful hosted validation of the exact replacement SHA. This documentation update does not change the application. Verify the current [CI run and staging candidate](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) before staging.

The owner clarified that placeholder graphics may be used throughout development until the final sprites and scenes are made. This permits synthetic qualification with placeholders, does not approve production artwork and does not authorize deployment. The [seven remaining external acceptance items](completion-backlog.md) require authorized synthetic staging, device testing (including spoken controls and standalone launch), actual household calibration, backup policy and final artwork acceptance.

# Offline app-file substitution regression, December 16, 2026

The preceding [2bf1bff](https://github.com/the-d05/Petigree/commit/2bf1bff8dfd47302f573c888711d01449a3e65d9) passed [all three hosted jobs](https://github.com/the-d05/Petigree/actions/runs/49892841409). The new [worker validation](household-sync.md#tablet-setup-and-offline-restart) checks responses during installation, inspection, repair and cached reads rather than trusting cache-key presence. The regression simulates an HTTP 200 script substitution at a disposable gateway and a substituted cached script. Private trust and pending records must be unchanged by public repair.

Local Node 24.24.0 type and worker checks, 172 unit tests and production build passed; the local production server returned the expected MIME types for the public shell, static files and compiled scripts. The local environment lacked an executable Chromium browser. Validate the new gateway browser scenario, package reproducibility and all other jobs against the new SHA in [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation). The [first hosted run](https://github.com/the-d05/Petigree/actions/runs/49917438603) passed Firefox and WebKit, package and TLS steps, and the new rejection and repair scenarios, but its credentials assertion mixed legitimate authenticated page script fetches during initial navigation with explicit worker repair requests. The revised gateway test isolates the repair window and checks its substituted-script requests without excluding credential-bearing requests from the assertion. Local production smoke and a built-worker event harness passed. A05.18 and A09.03 remain unverified until the replacement hosted run passes. Physical standalone launch, spoken controls, authorized staging, household calibration and backup policy, and approved artwork remain separate gates. No live data, artwork or deployment changes.

# Tablet launch and offline file repair, December 16, 2026

[be16481](https://github.com/the-d05/Petigree/commit/be1648149b34e658decb3c22bdcc5b8a8a2aa4b9) passed [all three jobs](https://github.com/the-d05/Petigree/actions/runs/49856249727). Its downloaded staging bundle matched the hosted archive checksum and independently logged manifest digest. Use the [replacement revision's run](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) and its own package for this change.

[Tablet setup](household-sync.md#tablet-setup-and-offline-restart) separates standalone display, public file availability and the trusted feeding copy. Local type checks, 170 unit tests, production build and the Chromium browser suite passed. [Synthetic eviction](../scripts/device-setup.mjs) removed the cached shell and a script, rejected a shell from another build, repaired the files without credentials and required fresh opt-in after independent loss of the feeding copy. [Display simulation](../scripts/session-deadline.mjs) verified that standalone mode can still lack offline launch support.

The [matrix](acceptance.csv) remains at 175 tested of 183 mandatory criteria before checking A09.03 on this revision. Seven device, household, host and artwork items remain after a successful run. [A05.04](staging.md#e02-and-e03-household-protocol) still requires an actual Android launch. No staging, artwork, device management or fullscreen changes.

# Offline staging package and service startup, December 16, 2026

[016b20d](https://github.com/the-d05/Petigree/commit/016b20d9af3fc2820fe364cf67d208126fb72fe3) passed [all three hosted jobs](https://github.com/the-d05/Petigree/actions/runs/49853852342). Verify the replacement SHA and manifest in [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) before using its [candidate](runtime-package.md).

Two clean Linux x64 builds on Node 24.24.0 produced identical compressed runtime archives with locked production dependencies. The unpacked application passed startup configuration tests, forced restart, backup and restore and a synthetic TLS proxy exercise with no npm install on the target. The verifier rejected altered archives, modified units, manifest substitution, links and unexpected files. The local systemd check needed a temporary unit pointing to the local Node binary. Verify the shipped /usr/bin/node path, permissions and restart on the authorized host.

The [matrix](acceptance.csv) has 175 tested mandatory criteria plus A09.03 when the current revision passes all jobs. Seven of 183 still require device, household, staging or artwork evidence. The next milestone is an authorized [synthetic trial](staging.md). Existing artwork can carry that trial. [Reference photos](product-baseline.md) are needed only for the final design phase. No infrastructure or household changes.

# Gateway outage and interrupted feeding recovery, December 16, 2026

[b295091](https://github.com/the-d05/Petigree/commit/b295091161a87c4b8ba9a7045430a63d7d62dd77) passed [all three hosted jobs](https://github.com/the-d05/Petigree/actions/runs/49851131359). Check A09.03 on the replacement revision in [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation).

[Outage handling](household-sync.md#gateway-outages-and-stalled-requests) now covers a responsive gateway with an unavailable backend, a partially delivered shell and a committed feeding whose acknowledgment stalls. A refused local save is reported separately from pending changes. Totals and plans pause when feeding history cannot be reconciled. The local synthetic checks passed 166 tests, type checking, production build and Chromium feeding, household, gateway and midnight workflows.

The [matrix](acceptance.csv) has 175 tested of 183 mandatory criteria before checking A09.03. The seven remaining device, household, staging and artwork criteria are independent of that check. See the [release gates](implementation-gates.md) and [remaining work](completion-backlog.md). No household data, artwork changes or deployment.

# Recovery after reauthentication and database verification, December 16, 2026

[ee76286](https://github.com/the-d05/Petigree/commit/ee762864c455622e66b52ae593440b733f889f8a) passed [all three jobs](https://github.com/the-d05/Petigree/actions/runs/49808314684). Confirm A09.03 on the new revision in [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation).

[Pending history checks](household-sync.md#queued-work-after-signing-in-again) survive session denial and partial delivery. Old queued entries require review. The [database checks](storage-recovery.md) now run on current schemas as well as upgrades. [Standalone backups](scheduled-backups.md) reject inconsistent histories and damaged attachments before publication. [Synthetic measurements](longevity.md#database-verification-and-health-probes) show higher startup cost for large ledgers and much cheaper repeated health checks.

The local production build, type checks, 159 tests, Chromium feeding and household scenarios, forced restart and backup verification passed. The [criteria](acceptance.csv) include 169 tested of 177 mandatory before hosted verification. [Remaining gates](implementation-gates.md) include device, staging, recovery, household and final artwork decisions. No deployment, private records or asset changes.

# Session limits, planning and Settings, December 16, 2026

[fe833e6](https://github.com/the-d05/Petigree/commit/fe833e6c766ae433d7e51aaec5f6a3ac0ab29367) passed [all three jobs](https://github.com/the-d05/Petigree/actions/runs/49804603802). Check the replacement SHA separately in [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation).

The [session policy](household-sync.md#session-expiry-and-offline-restart) retires legacy copies whose expiry cannot be tied to sign-in. Offline restart requires fresh opt-in after that upgrade. Pending requests survive. [Settings](../src/lib/components/SettingsEditor.svelte) retains failed edits across tab changes. Planner version 6 addresses decimal boundaries and keeps review-only projections out of serving suggestions.

Local synthetic checks passed on Node 24.24.0, including 150 tests, type checks, production build, smoke and restore, TLS proxy, Chromium household and midnight workflows, and [expiry during correction](../scripts/session-deadline.mjs). The [matrix](acceptance.csv) has 165 tested criteria out of 173 mandatory before checking A09.03 on this push. Remaining [gates](implementation-gates.md) include device and screen reader trials, authorized staging, backup and calibration decisions and the final artwork hold. No deployment or live data use.

# Document and export qualification, December 16, 2026

[196af4f](https://github.com/the-d05/Petigree/commit/196af4f0d4bb03ee253a63b5f01f34cec686cebb) passed [all three hosted jobs](https://github.com/the-d05/Petigree/actions/runs/49803813027). The next revision addresses measured document and export bottlenecks. Local validation passed 137 tests, type checking, build, production smoke and fresh-service restore. [Measurements and limits](plan-archive.md#documents-at-the-storage-limit) cover a ten-year ledger plus plans and 50 MiB of synthetic files.

Use [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) to resolve A09.03 against the exact current revision. [Remaining gates](implementation-gates.md) are separate from CI. The [owner's artwork hold](product-baseline.md) remains effective. No changes to sprites or images are authorized before the final phase and receipt of reference photos.

# Ordered plan archive and care isolation, December 16, 2026

[5cf5cda](https://github.com/the-d05/Petigree/commit/5cf5cda9f00eb284008204e8cd6b11487636e1a1) passed [all three hosted jobs](https://github.com/the-d05/Petigree/actions/runs/49749012818), including offline queue recovery and session denial on Chromium, Firefox and WebKit. The [owner decision](product-baseline.md) now defers all sprite and image design to the final phase after reference photos arrive. Existing generic art is unchanged by this increment.

The [archive study](plan-archive.md) motivated [schema 2](storage-recovery.md). A dedicated Care controller preserves unsaved edits across tab changes and rejects stale refreshes. Denied private writes trigger sign-out and local trust removal. The trusted restart path avoids redundant ledger cloning and repeated network recovery writes.

Local checks passed 132 unit tests, type checking, production build, synthetic backup and restore, Chromium household and feeding workflows, and the long-history browser study. Check the exact application revision in [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation). [Remaining work](completion-backlog.md) includes physical acceptance and separate authorization for staging. No live database was opened or upgraded.

# Engineering qualification, December 16, 2026

[14eb4b3](https://github.com/the-d05/Petigree/commit/14eb4b3c38c434ff45fae6623e9261042f56fc7d) passed [all three jobs](https://github.com/the-d05/Petigree/actions/runs/49746865393). The revision introducing this entry adds [bounded replay, history divergence and session recovery](household-sync.md#review-and-replay-decisions), a collapsible recap, four synchronization states and [pixel art revisions](visual-standard.md).

Local Node 24.24.0 validation passed 126 unit tests, type and worker checks, build, production smoke and restore, Chromium browser, household and visual workflows. The [ten-year correction study](replay-benchmark.md) exercised 43,836 existing events, a competing change, 84 retained requests and restart retry. Check this exact published SHA in [GitHub Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) for package reproducibility, security checks and the new Firefox and WebKit reconnection cases. [Five independent gates](implementation-gates.md) govern remaining work. No staging or live use is approved. Earlier entries follow for traceability.

# Offline recovery and session changes, December 16, 2026

The preceding [application revision c78a500](https://github.com/the-d05/Petigree/commit/c78a500a8cc83f600d1d6ddf65b8a53b71840ca8) passed [all three hosted jobs](https://github.com/the-d05/Petigree/actions/runs/49745906492), including the compressed package comparison, production-only smoke, HTTPS regression, browser workflows and full dependency audit. Local Node 24.24.0 builds of that revision produced identical archives with SHA-256 `166c6eaf47ad5c1b64357ff6676a582064e3faee8ba817f12edcf4db2831e712`. Compare within one toolchain as described in [runtime packaging](runtime-package.md).

The replacement revision adds [atomic local acknowledgment and session changes](household-sync.md#interrupted-writes-and-sign-out). Verify the exact commit in [branch CI](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) before relying on its result. The [open gates](completion-backlog.md) include physical installation, spoken interaction, infrastructure and household decisions. No staging, deployment or main merge is authorized. Entries below are historical.

# Scheduled recovery increment

The preceding application f7b3cb179c957224ee32b547a74cf48346275004 passed [hosted validation](https://github.com/the-d05/Petigree/actions/runs/49689950195). The new [backup cycle](scheduled-backups.md) passed local synthetic smoke and systemd-analyze verify on systemd 257. No units were installed or enabled. Hosted validation of the new revision and the [remaining gates](completion-backlog.md) are required.

# Longevity and incremental synchronization

The [benchmark report](longevity.md) records the synthetic comparison against 7c00db4 ([run 116](https://github.com/the-d05/Petigree/actions/runs/49687709429)). The application changed after that run. Verify hosted CI for the replacement revision. The [remaining gates](completion-backlog.md) still apply.

# Engineering maturity increment: selective offline reconciliation

Application revision 288f3554b44900b9969f5a582907129e7e1ca4b1 passed [hosted run 115](https://github.com/the-d05/Petigree/actions/runs/49687423460), verified against its exact head SHA. All jobs and steps succeeded. This does not qualify the project for staging or household deployment during the reopened maturity phase. Previous branch head 56f6c8f passed [hosted validation](https://github.com/the-d05/Petigree/actions/runs/49635363329). The former A05.03 evidence verified successful whole-batch replay, not selective conflict resolution.

The conflict review now classifies each queued entry independently, previews its effects on the latest ledger, requires explicit checkbox selection before local discard, and retains and restages unselected valid work in original queue order. Dependent entries that cannot replay remain blocked; a reset-generation entry cannot be restaged. Lost acknowledgments are recognized by reducer fingerprint validation. A review is rejected if server generation/revision changes or the full IndexedDB queue differs. Apply is transactional for the local queue only; server acknowledgments remain individual, idempotent operations. A request already in flight on another tab can still arrive at the server; discarding a local copy never reverses a committed event.

Strict npm install on Node 24.24.0, application and worker checks (zero errors/warnings), 79 tests in 15 suites, production build, HTTP smoke and synthetic HTTPS regression passed locally. Playwright 1.56.1 locked Chromium headless shell 141 passed browser (including mixed-conflict, stale queue and server preview, cancellation, reload and generation reset), household, midnight and visual scripts (45 synthetic captures). Full npm audit reported zero vulnerabilities. Hosted run 115 passed the complete CI pipeline with Node 22 and locked browser tooling. The acceptance matrix has 132 of 134 software criteria tested, two physical-device checks unverified, four external groups open and two optional groups excluded. These counts do not measure the newly reopened long-term maturity work. See [open gates](completion-backlog.md). The historical pin below is not authorization to deploy the replacement.

# Qualified software revision, December 15, 2026

Pin `4c60683e5acbf1aa6c6e5877eb54aebbdbe65b96` for [isolated staging](staging.md). [Hosted validation passed](https://github.com/the-d05/Petigree/actions/runs/49634914707). The dependency workflow did not apply to this scripts-only change. RC2 `a902a3acce4e4f8d51acd9d3df2b90890c41e00d` passed [validation](https://github.com/the-d05/Petigree/actions/runs/49633439903) and [dependency review](https://github.com/the-d05/Petigree/actions/runs/49633439852). The following older summaries reflect their original evidence dates.

A disposable sentinel reproduced silent overwrite by rename. Publication now requires a fresh name on a local filesystem supporting hard links. A collision fails without replacing the previous archive. The smoke test restores a separate copy, checks snapshot bytes after login, verifies mode 0600 and exercises stale WAL and future schema refusals. The product baseline is unchanged.

Clean git archive of the pinned revision on Node 22.24.0 passed strict npm ci, diagnostics, 76 tests in 15 files, production build, full npm audit (zero reported), smoke, HTTPS, browser, household, midnight and visual scripts (45 captures). No new UI changes. The [matrix](acceptance.csv) records 131 of 133 software criteria tested. Actual spoken output and installed OS launch remain open, along with four household groups. No Proxmox deployment or household approval.

# RC2, local qualification on December 15, 2026

Use the exact revision containing this entry. Base db34a25. Production approval withheld. See [the matrix](acceptance.csv) and [open gates](completion-backlog.md). The RC1 results below are historical.

The independent review found that prior domain-only evidence missed cross-day UI state and finalized wet reconciliation. The updated matrix has 127 supported software checks out of 130, four open external acceptance groups, and two optional groups. The three unverified items are spoken assistive output, operating-system installation and hosted CI on this exact revision.

On Node 22.24.0, strict installation, Svelte diagnostics, service-worker type checking, 76 tests across 15 suites, production build, six integration scripts and full npm audit passed locally. The browser used Playwright 1.56.1 and Chromium 141. These runs used isolated temporary databases and synthetic records. No deployment was performed.

# Petigree release candidate RC1
Date: 2026-12-15.
Application SHA: `c0e1dfd73d1d2b888daf2b2eba13a9d6297d9e03`
GitHub Actions: https://github.com/the-d05/Petigree/actions/runs/49628676615
Status: application candidate verified by hosted CI; isolated acceptance only; production approval withheld.

## Evidence
- 124 of 126 software criteria verified (98.41%); 2 external-device checks still unverified within this inventory. Four separate household acceptance groups open. Optional groups not counted.
- Svelte check: zero errors and warnings. Vitest: 75 tests, 15 files. Production build, API, security, TLS, database restore, browser, household, offline, retention, visual and production audit stages all passed.
- Visual artifact: 16920299498, 45 screenshots at 1440×900, 800×1100, 360×800, downloaded SHA-256 67bb1fc3fc94be6111f98b83f22e0f413a6229a854d40506089c47fd0cd1717d. Reviewed contact sheets and preceding full-size corrected mobile dialog. Artifact availability is time-limited; scripts reproduce it.
- Production audit zero findings. Browser tooling install reported seven findings in the broader dependency graph; review full audit and remediation separately before promotion.
- No real household data or physical acceptance. No independent subagent review.

## External acceptance protocol
Run only on an authorized disposable synthetic instance. Record date, device/OS/browser, candidate SHA, pass/fail, reproduction and evidence for every item. Do not substitute simulator results for physical checks.

1. E01: install from the exact candidate in isolated unprivileged LXC with HTTPS reverse proxy and systemd. Test health, HTTP rejection, secure cookies, origin, 6 MiB limit, SSE, restart, restricted file permissions. Verify installation and launch using the actual intended browser/OS (A05.04).
2. E02: on actual portrait tablet, record offer, toggle undo, hold, drag at all eight intervals, release, cancellation by scroll, correction, integer treats, dry top-up, rollover and offline restart. Confirm no duplicate commits; test a second device. With actual screen reader (F03.07), confirm spoken name, current value, instructions, focus return, Escape/cancel and no accidental save. Navigate all Settings groups and preview destructive actions without applying to real data.
3. E03: owner supplies real food-label measurements and approved nutritional reference; verify setup in a synthetic profile first. Do not prescribe a clinical target.
4. E04: owner approves backup duration and trusted device list. Restore a synthetic snapshot in isolation and verify hashes, revocation, generation and deletion audit. An older backup may contain deleted records; never restore it directly over live data. Clear stale local copies before reconnecting.

## Promotion and rollback
Confirm green CI on the promoted source, no unresolved security or data integrity defects, all external evidence, owner authorization, backup/restore and rollback. Do not deploy, merge or modify real infrastructure by default. Preserve the original database and sidecars when rehearsing a migration. Stop and isolate a failed instance; restore only a reviewed compatible backup in a fresh directory. Documentation commits may record evidence without modifying the pinned application tree.
