# FitGym Pro local deployment review

**31 December 2026 | Node 24.19.0 | Windows**

**Local verification passed. Hosted verification and production approval are pending.** The local checks cover the working files from both projects. At the final check, backend HEAD was 2d19004, with configuration examples and documentation still outside that commit. The frontend working tree included modified and untracked runtime files on top of e79ee53. Deploying the frontend's existing commit alone would omit tested changes. Verify both release revisions again before publishing.

## What ran locally

| Area | Result |
| --- | --- |
| Running applications | The FitGym Pro homepages on localhost ports 5173 and 5051 returned 200. The existing API accepted a settings preflight from the frontend with 204. Only root GET and OPTIONS requests went to the existing services. |
| Isolation | Separate test processes used temporary loopback MongoDB replica sets, synthetic users and test secrets. No configured database, SMTP account or Cloudinary account was used for test writes. Existing services remained running. |
| Backend | 43 tests passed. A clean install with development dependencies and a separate runtime install with npm ci --omit=dev succeeded. Production-mode startup, database health, public reads, sitemap filtering and rejection of an unapproved origin passed using the disposable database. Express runs directly on Node and has no separate compile step. |
| API inventory | 173 method and path pairs matched the router and reference. Each received a CORS preflight and anonymous request. All 145 protected routes rejected anonymous access. Excluded roles received 403. The 28 public probes covered lists, nonexistent detail IDs and invalid submissions. These probes check the access contract. They do not exercise every valid body or every ownership combination. |
| Browser and roles | Edge exercised admin, trainer, fitness-only and member sessions, expired sessions, forced password changes, registration, captured OTPs, recovery, sign-out and dashboard navigation. The final integration run passed with 293 local API requests. |
| Business flows | Attendance and reporting, membership and renewal, payment review and receipt access, assignment scheduling, feedback, exercise approval and withdrawal, workout steps, diet details and splash logo replacement were exercised. API tests also cover guardian decisions, trainer transfers and payment evidence isolation. |
| Cross-origin | A separate Vite instance at http://localhost:5174 connected directly to a disposable API at http://127.0.0.1:15051. The browser read fictional settings and plans and saw the expected 401 for an invalid session. |
| Frontend | 9 unit tests passed. Vite built the production bundle with a placeholder HTTPS API in a temporary copy. The browser smoke suite verified splash timing, fallback branding, reduced motion, public titles and descriptions, canonical and Open Graph tags, and private dashboard indexing directives. |
| Mobile | Corrected a minimum page width that caused 328 pixels of scroll width at 320 pixels. Corrected two invalid Tailwind hero sizing classes. Home page layout passed at 320, 360, 390, 768 and 1440 pixels. Sidebars and the splash preview were also checked. These are emulated viewports. |
| Performance | With 500 synthetic gallery entries, the indexed first page examined 21 keys and 21 documents for 20 results plus the next-page indicator. A final local sample of 50 requests at concurrency five measured 13 ms median and 21 ms p95. The entry JavaScript was about 93 kB gzip. These figures describe this machine only. |
| Data preparation | Both migration dry runs completed on fictional data. The index comparison reported no missing index groups after development model initialization. Hosted databases have independent records and index inventories. No production changes were applied. |

## Remaining issues

* Oxlint exited successfully. The backend had 17 warnings for existing empty modules. The frontend had 51 warnings, including 40 state updates in effects, nine component export warnings and two component definitions inside renders. Review the affected render paths before performance tuning. All 116 backend JavaScript files parsed.
* The local backend environment has repeated NODE_ENV and FRONTEND_URL keys and an unused FRONTEND_UR spelling. The live local values were preserved. Set each key exactly once in the host configuration. The frontend's tracked .env.production contains a public API setting. Explicitly override VITE_API_URL for each build and verify the destination.
* The public site applies gym metadata in JavaScript. The initial HTML has fallback metadata. Crawlers that skip JavaScript may miss custom social cards. The backend sitemap view returns eligible URLs. No hosted sitemap XML, search indexing or live preview was verified. Only the homepage currently has a stable public browser URL.
* The backend has one admin role per deployment. Keep each gym and the software marketing deployment isolated. Review permissions before sharing an installation across unrelated organizations.

## Reproduce the local checks

Use clean sibling checkouts named Fitgym pro backend and FitGym Pro frontend. The frontend integration script locates its backend by that directory name. Use Node 24. Keep local environment files and generated output out of the release. Run these commands in a clean test checkout. The first backend test run may download MongoDB.

```powershell
Set-Location 'D:\WEB DEVELOPMENT\Fitgym pro backend'
npm.cmd ci
npm.cmd test
Set-Location '..\FitGym Pro frontend'
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run docs:api
$previousApi = $env:VITE_API_URL
try {
  $env:VITE_API_URL = 'https://api.example.invalid/api'
  npm.cmd run build
  if ($LASTEXITCODE) { throw 'Build failed' }
  npm.cmd run test:browser
  if ($LASTEXITCODE) { throw 'Browser smoke test failed' }
  npm.cmd run test:integration
  if ($LASTEXITCODE) { throw 'Integration test failed' }
} finally {
  $env:VITE_API_URL = $previousApi
}
```

The placeholder build above is for intercepted browser tests only. The browser suite requires Edge or BROWSER_BIN. Run docs:api in a disposable checkout because it regenerates the frontend reference. Windows failed to start one cached MongoDB executable during a rerun. The final suite used MONGOMS_SYSTEM_BINARY pointing to the working MongoDB 8.2.11 executable resolved by the clean backend install. This still creates a fresh replica set. To lint the backend from its project root after installing the frontend, use the sibling project's Oxlint binary.

```powershell
& '..\FitGym Pro frontend\node_modules\.bin\oxlint.cmd' config controllers middleware models routes scripts services test utils server.js
```

## Deployment configuration and order

1. Review both sets of Git changes, include required source, assets, lockfiles and tests, and exclude secrets and generated files. Record the reviewed revision of each project. Obtain release approval before pushing or deploying.
2. Reserve separate staging frontend and API origins. Substitute the actual HTTPS origins in the following table. Create separate hosting environments, a staging MongoDB replica set with its own database, a test mail sender and a separate media account. Use the backend [.env.example](.env.example) and the frontend .env.example as key lists.

| Service | Configuration |
| --- | --- |
| API host | Backend project root, Node 24, install with `npm ci --omit=dev`, start a persistent service with `npm start`. Accept the host's PORT. Configure HTTPS and a single trusted reverse proxy. For a serverless Express host use the default export in server.js and the provider settings in [DEPLOYMENT.md](DEPLOYMENT.md). |
| API environment | NODE_ENV=production, FRONTEND_URL=https://staging.example.org, GUARDIAN_APPROVAL_URL=https://staging.example.org/, JWT_EXPIRES_IN=1d. Set MONGO_URI to the staging replica set including its database name. Generate distinct JWT_SECRET and OTP_SECRET values of at least 32 random characters each. |
| Providers | Configure EMAIL_USER, EMAIL_PASS, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in the API host's secret manager. Leave CHATBOT_ENABLED and CHATBOT_AI_ENABLED false unless separately verified. Keep seed credentials and migration flags out of runtime. |
| Website host | Frontend project root, Node 24, install with `npm ci`, build with `npm run build`, publish only `dist`. Set VITE_API_URL=https://staging-api.example.org/api before building. Rebuild after changing it. |

3. Confirm the target database and backup restoration procedure. Run `npm run indexes:dry` on the intended staging database. For a legacy installation also run `npm run migrate:dry` and `npm run migrate:attendance:dry` on a sanitized staging copy. Stop on conflicts. Production automatic index creation is disabled. Review and separately authorize required index creation, data changes and initial admin setup using [DEPLOYMENT.md](DEPLOYMENT.md). Keep all database preparation commands out of build and startup hooks.
4. After approval, release the staging API first. Verify the following responses, then publish the website with the matching staging API URL.

```powershell
$api = 'https://staging-api.example.org'
$site = 'https://staging.example.org'
Invoke-RestMethod "$api/"
$health = Invoke-RestMethod "$api/api/health"
if (!$health.success -or $health.database -ne 'connected') { throw 'Unhealthy API' }
Invoke-RestMethod "$api/api/plans?limit=5"
Invoke-RestMethod "$api/api/settings?view=seo"
Invoke-RestMethod "$api/api/settings?view=sitemap"
$headers = @{ Origin=$site; 'Access-Control-Request-Method'='GET'; 'Access-Control-Request-Headers'='authorization,if-none-match' }
$preflight = Invoke-WebRequest -UseBasicParsing -Method Options -Uri "$api/api/settings" -Headers $headers
if ($preflight.StatusCode -ne 204 -or $preflight.Headers['Access-Control-Allow-Origin'] -ne $site) { throw 'Check hosted CORS' }
```

5. **Pending hosted verification** — confirm the released revisions, real HTTPS browser login and logout, all three dashboards, mail delivery, guardian links, Cloudinary transformations and cleanup, private proof delivery, upload limits, Atlas transactions and backups. Check shared rate limits, CDN cache headers, real devices, social previews, sitemap XML and performance under representative load. Use only fictional staging accounts.
6. After staging passes and production approval is granted, promote the same source revisions with separate production credentials and origins. Rebuild the frontend with the production API URL. Repeat read-only health and public checks. Monitor error rates, latency and database connections. If checks fail, stop writes where needed, restore the last compatible API and website versions with their previous environment settings and verify health. Reconcile any database changes separately.
