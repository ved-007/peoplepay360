# Deploying a private PeoplePay360 demo

Use a single Node 24 instance and persistent local storage. The project includes a multi-stage Dockerfile. This configuration is for a private demonstration with fictional records. Keep the app behind a trusted HTTPS reverse proxy and block direct public access to the backend.

## Runtime configuration

| Setting | Value |
|---|---|
| NODE_ENV | production, set in the container |
| PUBLIC_ORIGIN | Exact public HTTPS origin without a trailing slash, for example https://hr.example.org |
| ADMIN_EMAIL | Initial administrator login on the first start |
| ADMIN_PASSWORD | Unique random secret, at least 16 characters, injected at runtime |
| DATA_DIR | Writable persistent directory, default /data in Docker |
| PORT | Internal HTTP port, default 3600 |
| SMTP_HOST | Leave unset for local outbox delivery |

1. Build the image with `docker build -t peoplepay360 .`.
2. Set PUBLIC_ORIGIN, ADMIN_EMAIL and ADMIN_PASSWORD through your hosting provider's secret settings or an ignored local file named `.env.hosted`. Keep secrets out of source control and build arguments.
3. Start one container with `docker run -d --name peoplepay360 --env-file .env.hosted -v peoplepay-data:/data -p 127.0.0.1:3600:3600 peoplepay360`. A bind mount needs write permission for the node user.
4. Terminate HTTPS at the proxy and preserve the original Host header. Route requests to internal port 3600. Check `/healthz`, then sign in through HTTPS. Hosted sessions require secure cookies and the configured browser origin.
5. Back up hosted.db with SQLite's backup mechanism plus the outbox before changing versions. Keep the same volume across restarts. Bootstrap credentials initialize a new database only. Changing the environment later does not reset an existing account.

For a non-container host run `npm ci`, `npm run build`, set the runtime variables above, then run `npm start`. Do not set NODE_ENV to production until after installing build dependencies. The app refuses hosted startup without its required settings. Only the administrator login is provisioned alongside fictional HR records. The local demo uses a separate peoplepay.db file. This project is not a static site or a horizontally scalable serverless deployment.
