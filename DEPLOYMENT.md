# FitGym Pro V2 deployment

The [local readiness report](DEPLOYMENT_READINESS.md) records the tested release inputs, remaining checks and promotion order. The local test configuration is disposable. Configure each hosted service independently.

## Deployment boundary

Use one backend, one database and one separately controlled media account per gym. Configure different JWT and OTP secrets for every gym and environment. Never point previews, local tools or tests at the live database. Enable Atlas backups, limit database access to trusted egress addresses and use a dedicated account with access only to this database. Transactions require a replica set. Confirm that a backup can be restored before any schema work.

## Prepare staging on Node 24

From the project root in PowerShell, in a clean checkout containing the new files, run

```powershell
node --version
npm.cmd ci
npm.cmd test
```

The test dependency downloads a temporary MongoDB executable if needed. It uses localhost and fictional data. Allow loopback and the initial binary download on the test machine. No .env is needed for these tests. SMTP and Cloudinary are simulated. The suite never uses the hosted database.

Copy .env.example to .env only for a new environment. Never overwrite a configured .env. Use the hosting provider's secret manager for hosted environments. Set the following variables before starting the service.

* NODE_ENV=production. Use PORT=5051 locally or the port assigned by the host.
* MONGO_URI must include the intended database name. Use an Atlas replica set with TLS.
* JWT_SECRET and OTP_SECRET must be independent random secrets of at least 32 characters. Generate each separately in a password manager. JWT_EXPIRES_IN defaults to 1d. Bare integers are seconds.
* FRONTEND_URL contains exact comma-separated HTTPS origins without paths. Use the frontend root with a trailing slash for GUARDIAN_APPROVAL_URL. App.jsx reads action and token from the fragment and submits them to the guardian API. This also works on static hosts without a rewrite for a separate guardian path. Never log the fragment.
* EMAIL_USER and EMAIL_PASS configure Gmail SMTP on port 465. Use a dedicated sender and app password. Check actual delivery and sender identity in staging.
* CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET configure media. Verify that payment proofs require authenticated delivery.
* Leave CHATBOT_ENABLED and CHATBOT_AI_ENABLED false until reviewed. Optional configuration includes CHATBOT_MAX_MESSAGE_LENGTH, AI_PROVIDER, AI_MODEL and AI_API_KEY.
* ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD are only for initial seeding. Keep TEST_MEMBER_EMAIL, TEST_MEMBER_PASSWORD and MIGRATION_BACKUP_CONFIRMED out of the runtime.

## Data preparation

For a legacy installation, first run against a staging copy with personal data removed. Stop writers before applying changes. Review migration code and compare counts before and after.

```powershell
npm.cmd run migrate:dry
npm.cmd run migrate:attendance:dry
npm.cmd run indexes:dry
```

Password reset requests now record the session version when the code is issued. Existing short-lived recovery requests without this field will fail closed. Request a fresh code after the normal resend cooldown. No reset-record backfill is necessary. This does not change saved passwords or application secrets.

Inspect missing account fields including tokenVersion, age and guardian evidence, trainer ownership, publication metadata, duplicate records, old attendance dates and index conflicts. Do not invent approvals or backdate reviews. Re-review resources with missing publication evidence. The optional gallery seed uses node scripts/migrateGallery.js --dry-run. It assumes the frontend serves the bundled image paths. Skip it for real gallery data.

Only after separate authorization and verified backup, use the following commands in the intended environment. Skip both migrate commands on a fresh empty database. Run index creation even for a fresh deployment. Resolve conflicts manually before continuing. The index tool never drops indexes. Creation can enforce uniqueness and enable TTL expiration of old verification data.

```powershell
$env:MIGRATION_BACKUP_CONFIRMED = 'true'
npm.cmd run migrate:apply
npm.cmd run migrate:attendance:apply
npm.cmd run indexes:create
Remove-Item Env:MIGRATION_BACKUP_CONFIRMED
npm.cmd run indexes:dry
```

Stop on any command failure. Never put these commands in a build or startup hook. With one-time administrator variables set securely, run `node utils/seedAdmin.js` once for a new installation. Remove the variables immediately. Verify administrator ownership and rotate credentials if ownership changes.

## Start and verify

For a persistent Node host use `npm ci --omit=dev`, then `npm start`. Set up HTTPS, route through one trusted reverse proxy that replaces forwarded headers, prevent direct access to the Node port and supervise process restarts. Configure external throttling across replicas. The service assumes one proxy hop in production.

For Vercel, create a separate staging project at the backend root. Select Node 24, use the Express framework detection, leave the output directory unset and use `npm ci --omit=dev` for installation. The default export in server.js supplies the app. Vercel sets VERCEL=1. Configure environment variables separately for preview and production. Use the provider's private connectivity or fixed outbound addresses for Atlas. Check [Express hosting](https://vercel.com/docs/frameworks/backend/express) and [function limits](https://vercel.com/docs/functions/limitations) for the selected runtime. Test multipart request sizes including combined settings images and proof responses on the target plan. Use smaller images or a persistent host if the platform rejects uploads.

After explicit release approval, deploy the reviewed revision to staging first. Run these checks against its HTTPS origin, replacing the example host.

```powershell
$base = 'https://staging.example.invalid'
Invoke-RestMethod "$base/"
Invoke-RestMethod "$base/api/health"
Invoke-RestMethod "$base/api/plans"
```

Require success=true and database=connected. Check real browser CORS, OTP and reset delivery, guardian links, image replacement and cleanup, payment proof authorization and approval, assignment expiry, trainer reassignment, reports, backup restoration and rate limits across instances. Confirm that logs contain no credentials, tokens or medical information. Run load tests with realistic list sizes. Promote the same tested revision with separate production secrets only after sign-off. Monitor health, 429s, 5xx responses, mail failures and Atlas connection counts. For rollback stop writes, restore the prior compatible release and verify health. If data changed, restore a backup to a separate database and reconcile new writes before switching.
