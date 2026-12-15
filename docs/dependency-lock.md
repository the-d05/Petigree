# RC2 dependency review

A full audit of the original graph returned seven findings including two high and two critical. The minor-only experiment left six. The isolated strict upgrade selected SvelteKit 3.5.3, adapter-node 6.0.7, Svelte 5.61.1, Vite 8.4.4, its Svelte plugin 7.3.3, Vitest 5.1.2, TypeScript 6.0.3, svelte-check 4.8.1 and the OpenTelemetry API peer 1.10.0. No telemetry exporter is configured. Playwright 1.56.1 is pinned and installed from the same lock. Strict installation and full audit on Node 22.24.0 returned zero findings for the new graph. This result applies to the registry data at test time.

Lock SHA-256 99b74673f444e6cc599340b82c336205b6ba3bd31be73536d97227bb9a279120. All 102 non-root entries use registry.npmjs.org and include integrity values. The framework migration moves configuration to vite.config.ts, uses package subpath imports, and type checks the service worker against its dedicated configuration. Prior lock reviews below are historical.

# Dependency lock review
Generate the lockfile with the configured Node 22 environment using npm install --package-lock-only --ignore-scripts. Review resolved versions and integrity, then commit the actual generated file. Until a lockfile is committed, builds are not reproducible. Never reconstruct integrity values or hand-author a lockfile. CI exposes the generated lockfile as an artifact for review; once committed, CI uses npm ci.

Reviewed artifact 16915434493 from run 49618469091: lockfile v3, 159 dependency entries, all resolved to registry.npmjs.org with integrity metadata. SHA-256 of package-lock.json: 30f39163a6aa9e7583cd45b7f7226c8608455b12421eab4a4c95a18c6c25b209. Branch-scoped one-time workflow checks exact bytes and runs clean install, checks, tests, build, smoke and production audit before committing. Remove temporary write-enabled workflow after success.

Finalization passed run 49618945255 and committed a9bd7326039624c83be2a00c71c7a2bfd0de7516. Temporary write-enabled workflow removed; normal CI requires npm ci.
