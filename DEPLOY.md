# Private portfolio deployment

[Production](https://peoplepay360-one.vercel.app) runs on the Student Hobby team. Sign in to Vercel with an authorized account, then use your individual PeoplePay360 credentials. Change the initial password after first sign-in. Do not publish credentials or create public share links. Only fictional data is appropriate.

## Vercel release

The production release uses a standalone Node 24 function with a prebuilt Vite frontend. The normal Docker instructions below are an alternative. A direct deployment of the repository root will not configure the function.

1. Link the checkout with `vercel link --project peoplepay360 --scope student-56a3`. Keep Vercel Authentication set to All Deployments. The production environment needs PUBLIC_ORIGIN set to the exact HTTPS production alias, the attached private BLOB_READ_WRITE_TOKEN and a sensitive random CRON_SECRET.
2. Run `npm ci`, `npm test`, `npm run stage:portfolio`, `npm run smoke`, `npm run test:priority`, `npm run test:a11y` and `npm run test:hosted`. Staging copies only the built client, bundled server and package metadata to .vercel/portfolio.
3. Deploy manually with `vercel deploy --cwd .vercel/portfolio --scope student-56a3 --prod`. Verify anonymous requests redirect, then sign in and check the dashboard and a PDF. GitHub pushes run checks, not automatic releases.

## Storage and monitoring

Each function invocation opens a unique temporary copy of private/workspace-v1.gz. A write must match the existing object ETag before success is returned. If another session changed it first, reload and retry. This pattern targets a small, low-traffic demo. Snapshots are capped at 12 MB compressed and 64 MB expanded on read. Monitor usage on the Vercel dashboard. The free plan has usage limits. Outbox messages are included in the private snapshot and never sent externally.

The daily Vercel cron runs at 03:15 UTC. It strips sessions, stores a snapshot under recovery/day-0.gz through day-6.gz, reopens it and checks integrity. Inspect the Vercel cron logs and authenticated /api/healthz endpoint, which returns 503 for backups older than 36 hours. The GitHub privacy workflow checks the anonymous sign-in redirects independently. Backups share the private store's account and failure domain. They do not protect against deletion of the entire store. For independent retention, download an approved recovery snapshot into protected storage.

To rehearse recovery, download a recovery object through the private store dashboard. Use the unpack helper in server/snapshot.ts from an isolated Node process to inspect the database and outbox. Copy the files to a new empty directory before closing the helper and run the private container against that directory. Keep the live object untouched until a restore is explicitly approved. To roll back code, promote a known good deployment that supports the same snapshot format.

## Alternative persistent container deployment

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
