# Deployment draft
Not release-ready. Use only synthetic data until validation gates pass.

Node 22.13+ is required for node:sqlite. Build with npm install and npm run build after validating dependencies; use npm ci once a reviewed lockfile exists. Run under a dedicated unprivileged account. Set PETIGREE_PASSWORD to a strong unique password in a root-readable environment file, and set ORIGIN to the actual HTTPS URL. Do not expose the application over plain HTTP. For a reverse proxy on a separate container, override HOST to the private interface address and firewall the application port to the reverse proxy only. The sample service binds to loopback by default. The initial Basic authentication is provisional, not the final session-cookie design.

The health endpoint reveals availability only. Back up the database using SQLite's online backup facility, not a live copy of the main database file alone. JSON export is not a complete restore mechanism. Verify recovery on a separate instance. Never commit the environment file, database or private attachments.

Deployment is blocked by unverified build/tests and outstanding feature/security acceptance gates.
