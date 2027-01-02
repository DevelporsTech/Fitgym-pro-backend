# FitGym Pro membership approval

## What changes for the gym

Open **Admin → Settings → Membership Approval Settings**. New installations and existing settings documents without a policy use **Manual Approval**. In Manual mode an administrator can approve before or after verifying payment. Approval alone grants no access. **Automatic Activation After Verification** skips the separate decision when the last required check passes. A mode change does not bulk-approve existing records. Evaluation happens on submission, eligibility verification, guardian finalization, payment approval and manual approval.

**Admin → Membership Requests** shows applications created through the updated join flow. Search by name or email and filter by UTC submission dates or stage. Pending Review counts all unresolved applications, including information holds. The other pending cards show the current blocking stage. Automatic and Manual count completed activations. The sidebar count refreshes after review, after payment approval and periodically. Select **View details** to review evidence and reach Members, Guardian Approvals and Payments.

1. A verified active member submits a phone, active plan ID and age in whole years from 1 to 120. The declaration only selects the initial checks. The existing unique member keys prevent a second application.
2. Staff verify eligibility in Members. For minors use the existing guardian email consent flow, then verify age and guardian identity in Guardian Approvals. A guardian response alone cannot activate a membership. A member cannot submit a minor's payment.
3. Verify receipt of funds independently in Payments. Proof images and payment creation never mark a payment paid. Only administrators may confirm funds, with the separate guardian-managed confirmation for minors. The initial payment must match the requested plan, price and duration. Rejected payments can be resubmitted.
4. To pause a request, choose **Request information** and enter a reason the member can read. The member can contact the gym through the progress tracker. Approve to release the hold after checking the response. A rejection is final for the application. Resolve outstanding payments first. The workflow does not void settled payments or issue refunds.
5. Activation requires all checks, a current active and verified account and no unresolved hold. The transaction stamps the actual start and expiry in UTC, consumes one verified payment and records the approval method. It cannot extend the same membership twice. Renewals keep the existing paid renewal rules.

Members can follow progress on Dashboard and My Membership. The contact button uses validated public WhatsApp, email or phone in that order. Without any online contact it displays front desk guidance. Regular profile refresh picks up decisions. Fitness-only permissions remain in force until activation. The application decision is separate from the stored membership status, so a rejected applicant has no active membership.

## Private API

All paths below start with `/api`. Administrator endpoints require the existing verified, active administrator session. Responses are private and non-cacheable.

| Method and path | Usage |
| --- | --- |
| `GET /settings/membership-approval` | Read the private policy, including defaults. |
| `PUT /settings/membership-approval` | Replace the complete validated policy. |
| `GET /membership-requests` | List requests and summary counts. |
| `GET /membership-requests/count` | Unresolved application count. |
| `GET /membership-requests/:id` | Detail by Member ID. |
| `PATCH /membership-requests/:id` | Submit a review decision. |
| `GET /membership-requests/reminders` | Scheduler only. Requires the server secret, even for administrators. |

Policy fields and defaults are shown below.

```json
{
  "mode": "Manual",
  "requestNotifications": true,
  "adminEmails": false,
  "pendingReminders": true,
  "reminderHours": 24,
  "activationEmails": false,
  "expiryReminders": true
}
```

Modes are `Manual` and `Automatic`. Intervals are 12, 24, 48 or 72 hours. Administrator in-app and email preferences are independent. Member status updates use the existing notification bell. Expiry notices are in-app, once within three days of expiry and once at or after expiry per expiry date.

List parameters are `page` (default 1), `limit` (default 20, maximum 50), `search`, `from`, `to` (inclusive YYYY-MM-DD) and `status`. Valid status filters are Pending, Eligibility, Guardian, Payment, Automatic, Manual, Rejected, Overdue, NeedsInfo and Review. Summary counts use the search and date range across all stages.

Use `action` of `approve`, `reject` or `request-info`. Send the displayed `reviewedAt` ISO timestamp or null for an untouched request. A stale decision returns 409. A non-empty `reason` of up to 500 characters is required for rejection and information requests. Avoid confidential details in this member-visible text.

Existing endpoints include `POST /members/join`, `GET /auth/me`, `GET /members/me/membership`, `PATCH /members/:id/eligibility`, `PATCH /guardian-approval/:id/finalize` and the payment submission and approval routes. Read the caller's own application from `membership.application` on the profile or `member.application` on the membership response. See [the route inventory](API_DOCUMENTATION.md).

## Environment and rollout

- **New backend variable** — set `CRON_SECRET` on the existing Vercel backend using a long random secret. Keep it out of source control, frontend variables and URLs. A missing or incorrect secret fails closed. Vercel sends the value as a Bearer token.
- Retain the existing transaction-capable `MONGO_URI`, `JWT_SECRET`, `OTP_SECRET`, `JWT_EXPIRES_IN`, `EMAIL_USER`, `EMAIL_PASS`, Cloudinary variables and `FRONTEND_URL`. For guardian links configure `GUARDIAN_APPROVAL_URL` as the existing HTTPS approval page, especially when multiple frontend origins are allowed. Retain `VITE_API_URL` in the Cloudflare frontend. No new frontend secret or dependency is needed.
- **No data migration is required.** The policy and application fields are optional. Legacy records without an application remain on the existing explicit payment review flow and are excluded from the automatic decision queue. There is no backfill, reset, or automatic conversion of historical payments. No migration or index creation was run on the production database.
- Review `npm run indexes:dry` against the intended database after taking a backup. Review all proposed indexes and only with approval set `MIGRATION_BACKUP_CONFIRMED=true` for `npm run indexes:create` in the backend. Include the new collections for the audit and mail queue. MongoDB must support multi-document transactions. Rehearse on a disposable replica set first.
- After approval, release the backend to the existing Vercel project, then the frontend to the existing Cloudflare project. Verify the private policy and a fictional test flow in a non-production environment before enabling automatic mode. Return to Manual to stop automatic decisions on subsequent checks. Do not roll back to a payment controller that ignores the new application field while applications are pending.

## Scheduler and delivery

The checked-in backend `vercel.json` schedules `/api/membership-requests/reminders` at `0 6 * * *` in UTC. Confirm the job under the production project's Cron Jobs settings and inspect invocation logs. [Vercel's cron scheduling rules](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs) limit Hobby to one daily run within the scheduled hour. The account tier was not verified. The configured interval is a minimum elapsed time. Delivery occurs on the next eligible run, so a daily schedule cannot provide twice-daily checks. For 12-hour reminders use a plan supporting an hourly schedule (`0 * * * *`) or a trusted external scheduler sending the same authorization header. Use one scheduler.

Each run considers up to 100 due records and claims up to 10 due email jobs. Tune cadence for larger queues and monitor runtime. Overlapping invocations recheck due dates inside transactions. Reminders never trigger activation. Email jobs are committed with the event before delivery. Temporary SMTP 4xx responses can retry up to three total attempts. Permanent or ambiguous failures require checking the mail provider and the Failed or stranded Sending records before any manual retry. Never replay the membership approval to retry email. Protect the `MembershipEvent` and `MembershipMail` collections as private operational data.

## Gym Logo in Admin Settings

Select one PNG, JPEG or WebP image in the Gym Logo section, check the preview and click **Upload Gym Logo**. The separate upload saves only the logo and leaves other draft settings in place. **Save Settings** still submits the complete general settings form. The file must be readable and at most 4 MiB and 32 megapixels. The separate splash logo stays available when changing the gym logo.

## Files

### Created in the backend

- `controllers/membershipRequestController.js`
- `models/MembershipEvent.js`
- `routes/membershipRequestRoutes.js`
- `services/membershipActivation.js`
- `services/membershipEvents.js`
- `services/membershipReminders.js`
- `vercel.json`
- `MEMBERSHIP_APPROVAL.md`

### Modified in the backend

- `API_DOCUMENTATION.md`, `server.js`, `routes/settingsRoutes.js`, `middleware/uploadMiddleware.js`, `test/api.test.js`
- `controllers/guardianApprovalController.js`, `controllers/memberController.js`, `controllers/paymentController.js`, `controllers/profileController.js`, `controllers/settingsController.js`
- `models/Member.js`, `models/Notification.js`, `models/Settings.js`

### Created in the frontend

- `src/admin/MembershipApprovalSettings.jsx`
- `src/admin/MembershipRequests.jsx`
- `src/admin/checkLogo.js`
- `src/member/MembershipProgress.jsx`

### Modified in the frontend

- `src/admin/AdminHeader.jsx`, `src/admin/AdminLayout.jsx`, `src/admin/Members.jsx`, `src/admin/Payments.jsx`, `src/admin/Settings.jsx`, `src/admin/Sidebar.jsx`
- `src/admin/SplashSettings.jsx`
- `src/member/JoinGym.jsx`, `src/member/MemberDashboard.jsx`, `src/member/MembershipRenewal.jsx`
- `src/components/NotificationBell.jsx`, `src/context/useNotifications.js`, `src/context/useSidebarFocus.js`
- `scripts/integration-flows.mjs`, `scripts/local-api.mjs`

## Local verification

- Backend `npm test` passed all 50 tests with a temporary MongoDB 8.0.17 replica set, fictional data and mocked external services. Node syntax checks passed for 122 modules. The Vercel JSON parsed and both checkouts passed whitespace checks.
- Coverage included unverified accounts, duplicate requests, concurrent manual approvals, automatic activation, suspended accounts, retired plans, verified guardian-managed payment, rejected payment and retry, expiry, renewal, information holds, unauthorized access, notification deduplication, overlapping reminder runs and failed SMTP delivery. Gym logo tests covered admin authorization, truncated images, and multipart JPEG, PNG and WebP uploads.
- Frontend `npm run lint` returned success with 51 warnings. All 13 unit tests passed. `npm run build` and `npm run test:browser` passed. The membership requests screen is an on-demand chunk of 8.20 kB, 2.98 kB gzip.
- `npm run test:integration` passed with 301 local API requests. It exercised administrator, trainer and member workflows, sidebar keyboard navigation and widths of 360, 768 and 1440 pixels. It also verified independent gym logo upload while an unrelated invalid draft was present, cached branding, reload, the separate splash logo, request submission, policy saving, request review and the applicant's information hold. SMTP and Cloudinary were mocked. No live files were uploaded.
- `npm run preview` served a local production build on 127.0.0.1 port 4173. Lighthouse 13.0.1 ran three times per device against the public homepage. Scores below are medians.

| Device | Performance runs | Median | Accessibility | Best Practices | SEO | FCP | LCP | CLS | TBT |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile | 97, 96, 97 | 97 | 100 | 96 | 100 | 1.764 s | 1.914 s | 0 | 136.5 ms |
| Desktop | 98, 98, 98 | 98 | 100 | 96 | 100 | 0.398 s | 0.537 s | 0 | 0 ms |

The production API blocked the local preview origin on the public settings and chatbot requests. The browser reported CORS and network errors. These scores characterize the local fallback experience. Retest with a matching, authorized API origin and live branding before treating the numbers as hosted performance results. Keep production CORS restricted to approved origins. The full workflow used a separate local API with the real Express controllers and an isolated database.

Production delivery remains unverified. Confirm environment values, scheduler tier, cron invocations, email delivery, real Cloudinary uploads, cache refresh and cross-origin API access in a controlled hosted environment. No production mutation, migration, push or deployment was performed.
