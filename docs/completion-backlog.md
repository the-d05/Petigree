# Engineering maturity backlog

The previous staged candidate remains historical evidence only. This application revision must be requalified.

1. A05.03 and A05.05: prior batch-only reconciliation did not prove selective conflict handling. New per-entry review passed local mixed-conflict, canceled review, stale queue CAS, stale server revision, retained entry and generation-reset browser regression. Verify these in hosted browser CI. A09.03: previous head 56f6c8f passed [hosted validation](https://github.com/the-d05/Petigree/actions/runs/49635363329); requalify the replacement revision. No new staging pin until exact-SHA CI passes.
2. F03.07 and E02. Verify spoken names, eighth values, busy state, cancellation and focus restoration with assistive technology on the household tablet. Include long-history navigation, scrolling, one-handed gestures and retention confirmation.
3. A05.04 and E01. Verify actual PWA installation and standalone launch on the target OS, service restart, trusted offline restart, proxy limits, HTTPS and secure cookies in an authorized environment.
4. E03. Confirm actual food label versions, measured units, planning preferences and reference range with the household.
5. E04. Approve the backup lifecycle and device trust policy. Rehearse restoration with deletion reconciliation before reconnecting any live device.

6. Benchmark realistic synthetic 1/5/10-year workloads, including full-ledger storage and sync bytes, API latency, memory, startup, and concurrency; optimize verified bottlenecks and document migration/recovery evidence.
7. Automated backup scheduling, retention, failure reporting and recovery verification for unprivileged LXC remain to be independently evaluated. Expand browser acceptance to Firefox and WebKit and evaluate accessibility, responsive use and the original pixel-art visual direction. Continue targeted refactoring only with behavior regression coverage.

CI, deployment and household acceptance are separate decisions. No deployment or live records are authorized. See acceptance.csv for test evidence.
