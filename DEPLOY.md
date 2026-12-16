# Deploying a private PeoplePay360 demo

Use a single Node 24 instance and persistent local storage. The project includes a multi-stage Dockerfile. This configuration is for a private demonstration with fictional records. Keep the app behind a trusted HTTPS reverse proxy and block direct public access to the backend.

## Runtime configuration

| Setting | Value |
|---|---|
| NODE_ENV | production, set in the container |
| PUBLIC_ORIGIN | Exact public HTTPS origin without a trailing slash, for example https://hr.example.org |
| ADMIN_EMAIL | Initial administrator login on the first start |
| ADMIN_PASSWORD | First start only. Use a unique random secret of 16–128 characters |
| DATA_DIR | Writable persistent directory, default /data in Docker |
| PORT | Internal HTTP port, default 3600 |
| SMTP_HOST | Ignored in hosted mode. All messages stay in the local outbox |

1. Build the image with `docker build -t peoplepay360 .`.
2. Set PUBLIC_ORIGIN, ADMIN_EMAIL and ADMIN_PASSWORD through your hosting provider's secret settings or an ignored local file named `.env.hosted`. Keep secrets out of source control and build arguments.
3. Start one container with `docker run -d --name peoplepay360 --env-file .env.hosted -v peoplepay-data:/data -p 127.0.0.1:3600:3600 peoplepay360`. A bind mount needs write permission for the node user.
4. Terminate HTTPS at the proxy and preserve the original Host header. Route requests to internal port 3600. Check `/healthz`, then sign in through HTTPS. Hosted sessions require secure cookies and the configured browser origin.
5. Change the administrator password in the account menu. Remove ADMIN_EMAIL and ADMIN_PASSWORD from the runtime configuration and restart with the same volume. Confirm that the new password works. Without bootstrap variables, a missing volume fails startup.
6. Back up hosted.db with SQLite's backup mechanism plus the outbox before changing versions. Keep the same volume across restarts. Bootstrap credentials initialize a new database only. Changing the environment later does not reset an existing account.

For a non-container host run `npm ci`, `npm run build`, set the runtime variables above, then run `npm start`. Do not set NODE_ENV to production until after installing build dependencies. The app refuses hosted startup without its required settings. Only the administrator login is provisioned alongside fictional HR records. The local demo uses a separate peoplepay.db file. This project is not a static site or a horizontally scalable serverless deployment.

## Private portfolio operations

Give each reviewer a separate account with the minimum role they need. Never share the administrator login. Keep all employee records fictional. Place the service behind a private access gateway. The container expects TLS at the proxy, a preserved Host header, one replica and a persistent writable /data mount. Do not publish the internal HTTP port directly. Configure gateway request limits and health monitoring. The app limits login and password checks to eight per account and sixty overall per minute per process. Sessions end after 30 minutes without activity or eight hours total. Upgrading an older database signs existing sessions out once.

Run the following commands with Node 24.12+ in the app directory or within the running container. Replace the paths with mounted persistent locations. Each destination must be new. Store backups in an access-controlled encrypted location outside the app volume. The files contain account hashes, payroll records and local email attachments.

```sh
node server/recovery.ts backup /data /backups/peoplepay-001
node server/recovery.ts restore /backups/peoplepay-001 /staging/restored-001
```

Schedule backups at the host and alert on nonzero exit. The tool uses SQLite online backup and checks record references and file integrity. Restores clear sessions. The checksum manifest detects accidental changes and must be protected alongside the backup. Only use trusted snapshots. Verify a restored copy in isolation before switching mounts. Stop the old instance before switching. Preserve the prior volume as a rollback point.

For a forgotten administrator password, stop the service and use a one-off job with the same DATA_DIR. Inject RECOVERY_EMAIL and a new 16–128 character RECOVERY_PASSWORD through the operator's secret store. Run `node server/reset-admin.ts`, remove both secrets and restart. This command changes only an existing active administrator, records an audit event and revokes that account's sessions.

Run `npm run test:hosted` after building to exercise a temporary local HTTPS proxy. The test trusts its temporary certificate only in an isolated browser context. Real deployment still requires trusted TLS, host access controls, a backup schedule and a monitor for /healthz. Hosted mode cannot deliver real email or transfer money.
