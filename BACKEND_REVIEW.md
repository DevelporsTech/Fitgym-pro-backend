# FitGym Pro V2 backend review

## Release decision

Suitable for isolated staging. Production and commercial sign-off remain open. No deployment, Git push, production connection, database migration or live record deletion was performed. The workspace already contained extensive changes and untracked V2 files. Preserve those files when preparing a release.

## Prioritized findings and changes

Priority | Finding | Result
---|---|---
P0 | Settings, users, trainers, payments, attendance and other records share a database without tenant boundaries. | One gym per deployment. No multi-tenancy added.
P0 | Production disables automatic indexes. Missing unique indexes could allow duplicate pending payments, OTPs or attendance. | Added an index comparison command and separate opt-in creation command. The target database still needs inspection.
P0 | Session invalidation on logout and admin control of member login status were missing. | Added all-device logout and admin-only member activation and deactivation using atomic token version increments. Membership billing remains separate.
P0 | Assignment reads used weaker verification-date checks than the common membership validator. Published records could lack publisher evidence. | Reused the common validator and required publication evidence. Missing evidence can make old assignments unavailable until reviewed.
P1 | A second library implementation had different access rules. Workout library validation queried exercises for each workout. | Legacy imports now use the mounted member-scoped implementation. Workouts load dependencies in batches of 50. Pagination counts only eligible items.
P1 | Member profile editing and exercise re-review were missing. | Members may change their name transactionally. Fitness-only users need no Member record. Exercise re-review resets public visibility until a new decision.
P1 | OTP cooldown responses distinguished account state. Disabled accounts could verify. | Unified cooldown responses, removed verbose OTP logs and required active accounts. SMTP timing and registration conflicts may still reveal account state.
P1 | Guardian email URL and JWT lifetime could fail only on use. Vercel database production flags differed from the server. | Added startup checks and aligned production database settings. User serialization hides tokenVersion.
P1 | Pending member deletion overlooked assignment and guardian history. Gallery seeding wrote by default. | Added relationship checks and a read-only default gallery run. Existing deletion checks are separate queries and need concurrency testing.
P2 | Mongoose warned about deprecated update options. Payment proof downloads made a second full buffer. | Replaced new=true with returnDocument after in controllers. Proof responses write validated chunks while preserving the total size check.
P0 | Disabled accounts could request password resets, and older recovery tokens survived password changes. | Recovery checks active status and matches the account session version at issuance, verification and final update. Prior requests without a version require a fresh code.
P0 | A trainer could pass assignment checks just before a member transfer. | Assignment changes now check and write the current member inside the transaction. The transfer regression test verifies a 409, no stale title and no extra update notification.
P1 | Login, membership summaries and trainer lists could disagree with profile eligibility. | Shared checks enforce start, expiry, verification and guardian dates. The admin membershipStatus filter uses the computed value while status retains its previous meaning.
P1 | Public workout lists exposed a nested Mongoose representation instead of exercise fields. | Populate plain records and keep workout supervision requirements consistent with assignments. End-to-end tests cover library exercises, custom exercises, meal ingredients and allergy notes.
P1 | Chatbot data selection relied only on publication status. | Require public review evidence and exclude unavailable workout dependencies and inactive staff. No third-party AI provider was enabled.
P2 | Payment history loaded all records, and gallery upload limits differed between layers. | Optional payment pagination preserves existing clients. The gallery middleware and controller both enforce 4 MiB.

## Feature coverage

* Existing admin APIs expose totals for members, trainers, payments, complaints and resources, today's attendance, monthly reports and assignment stats. Use those endpoints together. No standalone admin dashboard controller was added. A consolidated financial ledger, revenue trends and exports are outside the current API.
* Trainer access uses active employment and the current member assignment. Shared library lookup requires type and memberId. Trainer management of private resources remains ownership-scoped. The existing ability to assign an approved private draft belonging to the trainer was preserved. Shared resources must be published.
* Assignment details already expanded library and custom workout steps, exercise images, instructions, rest, safety, supervision and diet meals. Nutrition is stored as plan tips and meal descriptions with allergy notes. There is no structured nutrient breakdown. Member progress uses assignment states, timestamps, feedback and completion statistics. There is no separate biometric progress system.
* Age, guardian, active membership and review gates remain in place. The existing administrator eligibility endpoint permits manually confirmed guardian consent. Decide whether offline verification is acceptable before launch. The emailed workflow requires consent and administrative finalization.
* Attendance uses Asia/Karachi. Check expiry using timestamps as well as status. A stored Active value alone does not prove that membership is current. No scheduled expiry writer was introduced.
* Review covered project inventory, route imports and model relationships, configuration, focused controller and utility inspection, and syntax for the complete JavaScript tree. This was not an independent line-by-line audit of every path. Seventeen remaining empty files have no implementation or mounted endpoints. Active join, assignment, dashboard and progress functions live elsewhere. No placeholder functions were added.

## Evidence

Node 24.19.0. The project had no npm test command. Added node:test with mongodb-memory-server as a development dependency. Tests start a disposable single-node replica set and a local Express listener. They override database and service configuration, intercept email and use fictional records. Some fixtures are inserted directly to test read paths independently of content creation validation.

Final integration run passed 27 tests with 0 failures and 0 skipped. A previous run exposed missing exercise names in the workout list. The corrected list and detail responses passed. The suite includes the following checks.

* Registration and throttling, OTP replay, recovery and session revocation, forced password changes, deactivation and reactivation, JWT expiry, CORS and malformed JSON.
* Trainer onboarding, profile changes, member transfers, private notifications, assignment edits during transfer, feedback, cancellation, progress and cross-trainer restrictions.
* Guardian consent and finalization, approval evidence, membership eligibility, dashboard counts, attendance correction, monthly reports and Karachi dates.
* Payment privacy, rejection and receipts, member history pagination, guardian-managed payment confirmations and two concurrent approvals producing only one renewal.
* Exercise, workout and diet approval, publication, withdrawal and re-review. Workout order, rest and supervision, nutrition guidance, complaints, branding, private payment settings and chatbot visibility.
* Gallery upload validation and replacement cleanup, plus signed proof delivery with simulated media services. SMTP, Cloudinary and remote proof responses use test doubles. The chatbot ran in local fallback mode.

All 111 JavaScript files passed node --check. The app imported its live routers and the documentation test compared 170 registered method/path combinations. That comparison does not verify each request schema, status code or response field. API_DOCUMENTATION.md lists primary response fields for frontend review. No live providers were exercised.

## Files changed in this review

* New files include controllers/accountController.js, scripts/indexes.js, test/api.test.js, API_DOCUMENTATION.md, BACKEND_REVIEW.md and DEPLOYMENT.md.
* Updated .env.example, package.json, package-lock.json, server.js, utils/mongodb.js, models/User.js, routes/authRoutes.js, routes/exerciseRoutes.js and scripts/migrateGallery.js.
* The follow-up review also updated services/membershipService.js, services/fitnessService.js, models/PasswordReset.js, middleware/roleMiddleware.js, middleware/uploadMiddleware.js, utils/checkMembershipEligibility.js, utils/chatbotContext.js and utils/sendEmail.js. The attendance, profile, trainerDashboard and workout controllers now share membership or resource checks.
* Updated controllers for assignment, assignmentLibrary, exercise, member, otp and payment. Also changed Mongoose update options in auth, complaint, gallery, guardianApproval, passwordReset, settings, trainer and trainerMember controllers.

## Commercial and deployment gates

Use one deployment and separate database, credentials, backups, signing keys and media namespace per gym. Branding and payment accounts are gym-wide. Every administrator has broad access. The seed script can create an additional administrator and does not establish exclusive ownership. Record who controls hosting, backups, email and media. Review branding in email templates and static content before selling a white-label edition. Adding a gym field alone would leave unscoped queries and indexes. A shared SaaS version requires separately approved tenant design and isolation testing.

Before release, test existing-data migrations on a sanitized copy, confirm indexes and backups, exercise live SMTP and Cloudinary in staging, verify upload cleanup after failures and test preview and production routing. Check distributed rate limiting at the gateway because process-local counters do not span instances. Verify proxy configuration, unpaginated library response sizes, concurrent reassignment and payment writes, and data retention. Expand coverage for remaining validation, concurrency and provider failure cases. Rehearse account recovery and upload limits in staging. Local tests cover representative workflows, not every field combination or deployment behavior. Review local business requirements for handling personal data and guardian records with a qualified adviser.

See DEPLOYMENT.md for exact commands, environment variables, optional migration steps, verification and rollback. No migration runs at application startup.
