# Engineering maturity backlog

Use the [independent release gates](implementation-gates.md) and [continuation prompt](continue.md). The latest [seven-day replay](replay-benchmark.md) isolates a competing reversal and preserves 84 valid entries. Initial review and grouped SQLite writes improved. Follow up on ten-year browser responsiveness, cold startup with a large trusted copy, cumulative plan and attachment storage and settings and care component boundaries. Keep host measurements separate from memory-backed synthetic storage.

See [household synchronization](household-sync.md), [runtime packaging](runtime-package.md) and [longevity evidence](longevity.md). Check A09.03 against the exact application SHA in [Actions](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation). Broader engineering and external gates remain open.

1. A05.03 and A05.05: prior batch-only reconciliation did not prove selective conflict handling. New per-entry review passed mixed-conflict, canceled review, stale queue CAS, stale server revision, retained entry and generation-reset browser regression in [hosted run 115](https://github.com/the-d05/Petigree/actions/runs/49687423460), closing A05.03, A05.05 and A09.03 for application SHA 288f3554b44900b9969f5a582907129e7e1ca4b1. Reopen A09.03 on replacement application revisions.
2. F03.07 and E02. Verify spoken names, eighth values, busy state, cancellation and focus restoration with assistive technology on the household tablet. Include long-history navigation, scrolling, one-handed gestures and retention confirmation.
3. A05.04 and E01. Verify actual PWA installation and standalone launch on the target OS, service restart, trusted offline restart, proxy limits, HTTPS and secure cookies in an authorized environment.
4. E03. Confirm actual food label versions, measured units, planning preferences and reference range with the household.
5. E04. Approve the backup lifecycle and device trust policy. Rehearse restoration with deletion reconciliation before reconnecting any live device.

6. The [1/5/10-year benchmark](longevity.md) now covers database growth, API latency, sync bytes, memory, startup and concurrent writes. Follow up on write amplification, full cold loads, attachment and archived plan growth, host power loss, and physical tablet limits. The [storage drill](storage-recovery.md) covers application and SQLite writer interruption. The storage schema remains at version 1.
7. The [backup cycle](scheduled-backups.md) is implemented. Real timer operation, disk pressure, missed runs, off-host restore, failure notification and household policy remain open. The [cross-browser review](visual-review.md) covers synthetic household, midnight and visual scenarios on Chromium, Firefox and WebKit. Extend offline and touch coverage beyond Chromium and assess the actual tablet and private artwork separately. Continue targeted refactoring only with behavior regression coverage.

8. Serving history now has a date filter and bounded pages. Full initial transfer, client-side sorting, and reading all attachment metadata on a care change remain scaling limits. Recheck scrolling and cross-device refresh on the intended hardware.

9. [Interrupted sync and sign-out](household-sync.md#interrupted-writes-and-sign-out) have synthetic browser coverage. Confirm tab suspension, IndexedDB eviction and offline expiry on the physical device. Older browsers without BroadcastChannel rely on subsequent authenticated requests to observe session invalidation.

CI, deployment and household acceptance are separate decisions. No deployment or live records are authorized. See acceptance.csv for test evidence.
