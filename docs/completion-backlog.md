# Engineering maturity backlog

The previous staged candidate remains historical evidence only. The selective conflict increment is validated at 288f355; the broader engineering maturity and external gates remain open.

1. A05.03 and A05.05: prior batch-only reconciliation did not prove selective conflict handling. New per-entry review passed mixed-conflict, canceled review, stale queue CAS, stale server revision, retained entry and generation-reset browser regression in [hosted run 115](https://github.com/the-d05/Petigree/actions/runs/49687423460), closing A05.03, A05.05 and A09.03 for application SHA 288f3554b44900b9969f5a582907129e7e1ca4b1. Reopen A09.03 on replacement application revisions.
2. F03.07 and E02. Verify spoken names, eighth values, busy state, cancellation and focus restoration with assistive technology on the household tablet. Include long-history navigation, scrolling, one-handed gestures and retention confirmation.
3. A05.04 and E01. Verify actual PWA installation and standalone launch on the target OS, service restart, trusted offline restart, proxy limits, HTTPS and secure cookies in an authorized environment.
4. E03. Confirm actual food label versions, measured units, planning preferences and reference range with the household.
5. E04. Approve the backup lifecycle and device trust policy. Rehearse restoration with deletion reconciliation before reconnecting any live device.

6. Next autonomous priority: benchmark realistic synthetic 1/5/10-year workloads, including full-ledger storage and sync bytes, API latency, memory, startup, and concurrency; optimize verified bottlenecks and document migration/recovery evidence.
7. Automated backup scheduling, retention, failure reporting and recovery verification for unprivileged LXC remain to be independently evaluated. Expand browser acceptance to Firefox and WebKit and evaluate accessibility, responsive use and the original pixel-art visual direction. Continue targeted refactoring only with behavior regression coverage.

CI, deployment and household acceptance are separate decisions. No deployment or live records are authorized. See acceptance.csv for test evidence.
