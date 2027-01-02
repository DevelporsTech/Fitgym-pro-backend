# ManeForge Gym V2 HTTP reference

Paths below include the API prefix. Send JSON unless uploading files. Use Authorization with Bearer followed by a space and the JWT. Public routes ignore login. A, T and M mean administrator, active trainer and member. T is restricted to assigned members and owned content for management. M reads their own records. A disabled, unverified or password-change-only account cannot use normal protected endpoints. Logout and password change accept temporary sessions.

Every JSON success includes success=true. Member account status takes the User ID, independent of membership expiry. Trainer marks use Present or Absent and only administrators correct existing attendance. The last column lists primary additional keys. Messages and cleanupPending may accompany writes. Lists marked P accept page and limit and typically return currentPage, totalPages and a total count. Error JSON includes success=false, message and sometimes code. Handle 400 invalid input, 401 expired session, 403 forbidden, 404 missing, 409 stale state, 413 oversized upload, 415 invalid image, 429 throttled and 5xx service failure. Replace path variables with 24-character MongoDB IDs. A dash means no input. Dates use ISO timestamps with an offset. Attendance uses YYYY-MM-DD and YYYY-MM in Asia/Karachi.

## Shared body formats

* Images use multipart/form-data with JPEG, PNG or WebP. Use image unless a different field is shown. Encode structured arrays in multipart as JSON strings where supported. Check deployment size limits before sending.
* Plan fields are name, price, duration in days, description, features[], popular and status.
* Trainer fields include name, specialization, experience, email, phone, bio, qualifications[], availability, status, joiningDate and image. Login creation requires a password and verified email ownership.
* Exercise fields are name, category, difficulty, equipment, description, instructions[], safetyTips, image and videoUrl.
* Workout fields are name, description, category, difficulty, equipment, exercises[], warmUp, coolDown, safetyTips and requiresSupervision. Each step has order, instructions, restGuidance, notes and either exercise (ID) or customExercise (name, category, difficulty, equipment, description, instructions[], safetyTips).
* Diet fields are name, description, category, meals[], nutritionTips, allergyNotes and image. Meals contain name, ingredients[], description and allergyNotes. Nutrition tips are guidance. There is no per-meal nutrient calculation.
* Review uses decision (Approved or Rejected), reviewNotes and ageSuitability (YouthAppropriate or AdultsOnly for approval). Supply customExercisesReviewed for workouts containing custom steps. Publication status is Draft, Published or Hidden. Editing content requires fresh review.
* Branding fields include gymName, tagline, primaryColor, appearance, heroHeading, heroHighlight, heroDescription, heroPrimaryButton, heroSecondaryButton, galleryLabel, galleryHeading, galleryHighlight, galleryDescription, email, phone, address, openingTime, closingTime, workingDays, chatbotEnabled, chatbotName, chatbotSubtitle, chatbotWelcomeMessage, chatbotPlaceholder, chatbotPrimaryColor, chatbotShowQuickQuestions, chatbotQuickQuestions, chatbotMemoryEnabled, chatbotMemoryDuration, chatbotShowMemoryIndicator, chatbotPosition, chatbotShowOnlineIndicator and chatbotShowBranding. Files use logo, heroImage, exerciseHeroImage, workoutHeroImage, dietHeroImage, splashLogo and socialShareImage.
* Payment settings use jazzCashNumber, easyPaisaNumber, bankName, bankAccountNumber and bankAccountTitle. Payments use Cash, JazzCash, EasyPaisa or Bank Transfer. Non-cash payments require paymentProof. Member payment access requires a membership and submission is subject to eligibility.
* Assignment fields are memberId, assignmentType (Exercise, Workout or DietPlan), resourceId, title, description, instructions, startDate and dueDate. Omit free-text guidance for minors and diet assignments. Details include assignment.resourceAvailable, resourceUnavailableReason and resource. Treat null as unavailable. Steps include the expanded exercise or customExercise. Progress moves from Pending to In Progress to Completed. A cancelled assignment is closed.
* Login returns token, user and mustChangePassword. Replace the JWT after changing the password. Logout invalidates all sessions. After registering, request a verification code. For reset, exchange the OTP for resetToken. For guardian links, read token from the URL fragment. A guardian response requires separate administrator verification.

## Membership and session behavior

See [Membership approval and operations](MEMBERSHIP_APPROVAL.md) for the private settings, review decisions, activation prerequisites and reminder schedule.

* Login, profile, and membership summary use membershipStatus and hasActiveMembership. An Active membership must have started, be unexpired and have valid administrator verification. A minor also needs dated guardian approval. The status is Pending for an incomplete review or future start, Expired for a past expiry on a previously active membership, and None for a fitness-only account. The stored status remains available on the Member record.
* The admin member list accepts status for the stored value and membershipStatus for the current computed value. Both accept Active, Pending or Expired and combine with search and plan filters. For example, GET /api/members?membershipStatus=Expired&limit=1 returns totalMembers for the dashboard without rewriting any membership records.
* GET /api/payments/my-payments preserves full history when page and limit are absent. Supplying either one returns currentPage and totalPages. The default page is 1 and the default limit is 10, with a maximum of 100.
* Password recovery requires an active verified account. The initial response is the same for unavailable accounts. A password change, logout, reset or account status change invalidates previously issued recovery codes and tokens. A user with a temporary password must still complete the mandatory change flow.
* For the assignment library, type and memberId are required. Supply page and limit for large lists. A transfer during a write may return 409. Refresh the roster and assignment before editing again.
* The public exercise, workout and diet libraries require administrator review and publication records. When a workout dependency becomes unavailable, remove the workout from the public view. The chatbot uses the same public visibility checks.
* Gallery images have a 4 MiB limit. On Vercel the shared upload middleware caps combined images at 4 MiB. A payment proof is returned as a private image response. The payment JSON includes hasPaymentProof and omits the media identifier.

## Website appearance

The full public GET /api/settings response contains settings.appearance. New installations use dark mode and allow switching. Each user can choose light, dark or the operating system setting. The frontend stores this personal preference locally, independently of authentication.

Only a verified active administrator can PUT /api/settings with an appearance field. Send a complete appearance object as JSON, or serialize that object as a JSON string in multipart requests. To change one option, copy the current appearance object from the full GET response and edit the desired value. Omit unrelated settings.

| Field | Accepted value |
|---|---|
| defaultMode | dark, light or system |
| allowSwitch | Boolean. When false, use defaultMode regardless of the saved personal preference. |
| dark and light | Each palette requires background, navbar, sidebar, card, input, primary, hover, heading, paragraph, border, buttonText, success, warning and error. Values must be #RRGGBB. |

Unknown keys, partial palettes, non-hex colors and conflicting primaryColor and appearance.dark.primary values return 400. The legacy primaryColor field still updates the dark accent. Appearance saves mirror the dark primary into that field. The default primary is #C6FF00 in dark mode and #4D7C0F in light mode. The full settings reset restores both palettes. The splash-only reset leaves appearance unchanged.

The public response maps the previous default ManeForge accent to the new palette without changing stored documents or other gyms. See MANEFORGE_REBRAND.md for the optional targeted update.

## Splash screen branding

Gym Logo can be saved independently using a multipart PUT to `/api/settings` with only the `logo` file. Use a complete PNG, JPEG or WebP up to 4 MiB and 32 megapixels. The saved public URL is returned in `settings.logo`.

The existing settings document stores splash branding alongside gymName, logo and primaryColor. Use the default full view for splash branding. Send a verified, active administrator's Bearer token for all writes. GET is public.

| Method and path | Request | Response on success |
|---|---|---|
| GET /api/settings | No body | 200 with success and settings |
| PUT /api/settings | Partial JSON or multipart/form-data. Send only changed fields. | 200 with success, message, settings and, when replacing or clearing the custom logo, cleanupPending |
| POST /api/settings/splash/reset | No body | 200 with success, message, settings and cleanupPending. Restores just the seven splash fields. |
| POST /api/settings/reset | No body | 200 with success, message, settings and cleanupPending. Restores all public gym settings including splash branding and preserves private payment settings. |

| Public field | Accepted update | Default |
|---|---|---|
| splashEnabled | Boolean. Skip the splash when false. | true |
| splashLogo | One uploaded image named splashLogo, or an empty string to remove the custom logo. The response contains its HTTPS URL or an empty string. Do not send a URL. | Empty string |
| useGymLogo | Boolean. Selecting the gym logo keeps the custom image for later. | true |
| splashTagline | Trimmed string up to 100 characters. An empty string hides the tagline. | Train Like a Beast. Rise Like a King. |
| splashBackgroundColor | Six hexadecimal digits prefixed by # | #0A0B08 |
| splashLoadingColor | Six hexadecimal digits prefixed by # | #C6FF00 |
| splashDuration | Number from 1 through 5 seconds, including fractions | 2 |
| effectiveSplashLogo | Read only. Equals logo when useGymLogo is true and splashLogo otherwise. An empty string means no image. | Current gym logo |

For multipart requests use the literal text true or false for booleans and a decimal number for splashDuration. Send the image as a file part named **splashLogo**. Accepted types are image/jpeg, image/png and image/webp up to 4 MiB (4,194,304 bytes). The server checks the signature, decodes the image and limits decoded input to 32 million pixels including frames. Existing settings upload names are logo, heroImage, exerciseHeroImage, workoutHeroImage and dietHeroImage. On Vercel all images together must fit within 4 MiB. To display a custom upload immediately, include useGymLogo=false in that same request.

Example partial JSON for PUT /api/settings

```json
{
  "splashEnabled": true,
  "useGymLogo": true,
  "splashTagline": "Train Like a Beast. Rise Like a King.",
  "splashBackgroundColor": "#0A0B08",
  "splashLoadingColor": "#C6FF00",
  "splashDuration": 2
}
```

Example GET response showing the branding portion. The settings object also contains the existing public home page, gallery, contact and chatbot fields.

```json
{
  "success": true,
  "settings": {
    "gymName": "ManeForge Gym",
    "logo": "/logo.png",
    "primaryColor": "#C6FF00",
    "splashEnabled": true,
    "splashLogo": "",
    "useGymLogo": true,
    "effectiveSplashLogo": "/logo.png",
    "splashTagline": "Train Like a Beast. Rise Like a King.",
    "splashBackgroundColor": "#0A0B08",
    "splashLoadingColor": "#C6FF00",
    "splashDuration": 2
  }
}
```

Older documents return the defaults for missing splash fields without requiring a migration. The API never returns the private asset identifier. A true cleanupPending means the new settings were saved but the previous asset could not be safely removed. Inspect media storage separately before retrying cleanup. Request errors return success=false and message. Expect 400 for invalid fields or duplicate files, 401 for missing or expired sessions, 403 for unauthorized accounts, 413 for oversized uploads, 415 for unsupported or invalid image content and 500 for upload or storage failures.

## Routes

Method and path | Access | Body fields | Query | Success fields
---|---|---|---|---
GET / | Public | - | - | message, version
GET /api/health | Public | - | - | message, database, timestamp
POST /api/auth/register | Public | name, email, password, phone, plan | - | message, accountType, membershipStatus, requiresVerification
POST /api/auth/login | Public | email, password | - | token, user, mustChangePassword
PATCH /api/auth/members/:userId/status | A | isActive (boolean) | - | user
POST /api/auth/logout | ATM | - | - | message
POST /api/auth/send-otp | Public | email | - | message
POST /api/auth/resend-otp | Public | email | - | message
POST /api/auth/verify-otp | Public | email, otp | - | message
POST /api/auth/forgot-password | Public | email | - | message
POST /api/auth/verify-reset-otp | Public | email, otp | - | resetToken
POST /api/auth/reset-password | Public | email, resetToken, newPassword, confirmPassword | - | message
PATCH /api/auth/change-password | ATM | currentPassword, newPassword, confirmPassword | - | token, user, mustChangePassword
GET /api/auth/me | ATM | - | - | user, membership, trainerProfile, assignedTrainer
PATCH /api/auth/me | M | name | - | user
GET /api/auth/admin-test | A | - | - | role
GET /api/auth/member-test | M | - | - | role
GET /api/auth/trainer-test | T | - | - | user, trainerId
GET /api/members/me/membership | M | - | - | member, membershipStatus
GET /api/members/me/trainer | M | - | - | hasTrainer, trainer
POST /api/members/join | M | phone, plan, age | - | message, membershipStatus, hasMembership
PATCH /api/members/dismiss-prompt | M | - | - | message, showMembershipPrompt
GET /api/members | A | - | P, search, status, membershipStatus, plan | members, totalMembers
PATCH /api/members/:id/eligibility | A | ageCategory, guardianApprovalStatus, eligibilityConfirmed, guardianConsentConfirmed | - | member, membershipEligible
POST /api/members | A | name, email, phone, plan | - | member
PUT /api/members/:id | A | name, phone | - | member
DELETE /api/members/:id | A | - | - | message
GET /api/members/:id | A | - | - | member
GET /api/plans | Public | - | optional P | plans, optional pagination
GET /api/plans/admin | A | - | - | plans, totalPlans
GET /api/plans/:id | A | - | - | plan
POST /api/plans | A | Plan | - | plan
PUT /api/plans/:id | A | Plan | - | plan
DELETE /api/plans/:id | A | - | - | message
GET /api/payments | A | - | P, status, method | payments, totalPayments
GET /api/payments/my-payments | M | - | P | payments, totalPayments
POST /api/payments | AM | memberId, planId, method, transactionReference, guardianManagedPaymentConfirmed, paymentProof | - | payment
GET /api/payments/:id/proof | AM | - | - | binary-image
GET /api/payments/:id/receipt | AM | - | - | receipt
GET /api/payments/:id | AM | - | - | payment
PATCH /api/payments/:id/approve | A | paymentReceivedConfirmed, guardianManagedPaymentConfirmed | - | payment, activated
PATCH /api/payments/:id/reject | A | reason | - | payment
GET /api/attendance/me | M | - | P, date, month, status | attendance, totalRecords, totalVisits
GET /api/attendance/me/report | M | - | month | member, month, summary, attendance
GET /api/attendance/my-attendance | M | - | P, date, month, status | attendance, totalRecords, totalVisits
GET /api/attendance/trainer/daily | T | - | date | date, totalMembers, members, present, absent, unmarked
POST /api/attendance/trainer/mark | T | memberId, date, status | - | attendance
GET /api/attendance/today | AT | - | - | date, present, absent, totalAttendance
GET /api/attendance/members | AT | - | P, date, search | date, members, totalMembers, summary
GET /api/attendance/report/:memberId | AT | - | month | member, month, summary, attendance
GET /api/attendance | AT | - | P, date, month, status, memberId | attendance, totalRecords
POST /api/attendance/mark | AT | memberId, date, status | - | attendance
POST /api/attendance/bulk | AT | date, records[{memberId, status}] | - | date, totalRecords, createdCount
PUT /api/attendance/:id | A | status | - | attendance
GET /api/trainers | Public | - | optional P | trainers, totalTrainers, optional pagination
GET /api/trainers/public | Public | - | optional P | trainers, totalTrainers, optional pagination
GET /api/trainers/admin | A | - | P, search, status, employmentStatus | trainers, totalTrainers
GET /api/trainers/me/dashboard | T | - | - | dashboard
GET /api/trainers/me/profile | T | - | - | trainer
PUT /api/trainers/me/profile | T | phone, bio, image | - | trainer
GET /api/trainers/me/members | T | - | P, search | members, totalMembers
GET /api/trainers/me/members/:memberId | T | - | - | member
POST /api/trainers | A | Trainer, createLoginAccount, password, emailOwnershipConfirmed | - | trainer
PUT /api/trainers/:id | A | Trainer | - | trainer
POST /api/trainers/:id/account | A | email, password, emailOwnershipConfirmed | - | trainer
PATCH /api/trainers/:id/account/status | A | isActive | - | trainer
PATCH /api/trainers/:id/account/reset-password | A | password, confirmPassword | - | message
PATCH /api/trainers/:id/employment | A | employmentStatus | - | trainer
GET /api/trainers/:id/assignable-members | A | - | P, search | members, totalMembers
GET /api/trainers/:id/members | A | - | P, search | members, totalMembers
PUT /api/trainers/:id/members | A | memberIds[], allowTransfer | - | assignedCount, transferredCount
DELETE /api/trainers/:id/members/:memberId | A | - | - | message
DELETE /api/trainers/:id | A | - | - | archived
GET /api/trainers/:id | A | - | - | trainer
POST /api/complaints | M | subject, description, category, priority | - | complaint
GET /api/complaints/my-complaints | M | - | P | complaints, totalComplaints
GET /api/complaints | A | - | P, search, status, priority, category | complaints, totalComplaints
PATCH /api/complaints/:id | A | status, response | - | complaint
GET /api/complaints/:id | AM | - | - | complaint
GET /api/gallery | Public | - | optional P | gallery, totalImages, optional pagination
GET /api/gallery/admin | A | - | status, search | gallery, totalImages
GET /api/gallery/:id | A | - | - | gallery
POST /api/gallery | A | title, description, altText, displayOrder, status, image | - | gallery
PUT /api/gallery/:id | A | title, description, altText, displayOrder, status, image | - | gallery
DELETE /api/gallery/:id | A | - | - | cleanupPending
GET /api/settings/membership-approval | A | - | - | settings
PUT /api/settings/membership-approval | A | mode, requestNotifications, adminEmails, pendingReminders, reminderHours, activationEmails, expiryReminders | - | settings
GET /api/membership-requests | A | - | page, limit, search, status, from, to | items, summary, page, pages, total, reminderHours
GET /api/membership-requests/count | A | - | - | count
GET /api/membership-requests/:id | A | - | - | request
PATCH /api/membership-requests/:id | A | action, reason, reviewedAt | - | decision, activated
GET /api/membership-requests/reminders | Scheduler | Bearer CRON_SECRET | - | processed, delivered
GET /api/settings | Public | - | view (full, seo, sitemap) | settings or urls
GET /api/settings/marketing | Public | - | - | settings
PUT /api/settings/marketing | A | Software marketing fields | - | settings
GET /api/settings/payment | AM | - | - | paymentSettings
PUT /api/settings/payment | A | Payment-settings | - | paymentSettings
PUT /api/settings | A | Branding, SEO and splash fields | - | message, settings, optional cleanupPending
POST /api/settings/splash/reset | A | - | - | message, settings, cleanupPending
POST /api/settings/reset | A | - | - | message, settings, cleanupPending
POST /api/guardian-approval/request | M | guardianName, guardianEmail, relationship | - | guardianApproval
GET /api/guardian-approval/my-approval | M | - | - | approval
POST /api/guardian-approval/details | Public | token | - | approval
POST /api/guardian-approval/respond | Public | token, decision(approve/decline) | - | message
GET /api/guardian-approval/admin | A | - | P, status | totalRequests, approvals
PATCH /api/guardian-approval/:id/finalize | A | guardianIdentityVerified, ageCategoryVerified | - | status
GET /api/assignments/library | T | - | type, memberId, P, search, category, difficulty | resources, totalResources, assignmentType, allowInstructions
GET /api/assignments/me | M | - | P, status, assignmentType, memberId, trainerId, search | assignments, totalAssignments
GET /api/assignments/trainer | T | - | P, status, assignmentType, memberId, trainerId, search | assignments, totalAssignments
GET /api/assignments/stats | ATM | - | - | stats
GET /api/assignments | ATM | - | P, status, assignmentType, memberId, trainerId, search | assignments, totalAssignments
POST /api/assignments | AT | Assignment | - | assignment
PUT /api/assignments/:id | AT | title, description, instructions, startDate, dueDate | - | assignment
PATCH /api/assignments/:id/status | M | status | - | assignment
PATCH /api/assignments/:id/member-feedback | M | feedback | - | memberFeedback, feedbackAt
PATCH /api/assignments/:id/trainer-feedback | AT | feedback | - | trainerFeedback
PATCH /api/assignments/:id/cancel | AT | reason | - | assignment
GET /api/assignments/:id | ATM | - | - | assignment
GET /api/notifications | ATM | - | P, status, type, priority, search | notifications, totalNotifications, unreadCount
GET /api/notifications/unread-count | ATM | - | - | unreadCount
PATCH /api/notifications/read-all | ATM | - | - | updatedCount, unreadCount
PATCH /api/notifications/:id/read | ATM | - | - | notification, unreadCount
DELETE /api/notifications/:id | ATM | - | - | notificationId, unreadCount
GET /api/notifications/:id | ATM | - | - | notification
GET /api/chatbot/status | Public | - | - | enabled, aiAvailable, memoryEnabled, memoryDuration, settings, supportedLanguages, maxMessageLength
POST /api/chatbot/message | Public | message, memory | - | reply, page, source, memory
GET /api/exercises/public | Public | - | P, search, category, difficulty, view | exercises
GET /api/exercises/public/:id | Public | - | - | exercise
GET /api/exercises/admin | A | - | P, search, category, difficulty, status, approvalStatus, ageSuitability | exercises
GET /api/exercises/admin/:id | A | - | - | exercise
GET /api/exercises/me | T | - | P, search, category, difficulty, status, approvalStatus, ageSuitability | exercises
GET /api/exercises/me/:id | T | - | - | exercise
GET /api/exercises/pending | A | - | P, search, category, difficulty, status, approvalStatus, ageSuitability | exercises
GET /api/exercises/approved | AT | - | P, search, category, difficulty, status, approvalStatus, ageSuitability | exercises
GET /api/exercises/:id | Public | - | - | exercise
POST /api/exercises | AT | Exercise | - | exercise
PUT /api/exercises/:id | AT | Exercise | - | exercise
PATCH /api/exercises/:id/submit | AT | - | - | exercise
PATCH /api/exercises/:id/withdraw | AT | - | - | exercise
PATCH /api/exercises/:id/re-review | AT | - | - | exercise
PATCH /api/exercises/:id/review | A | Review | - | exercise
PATCH /api/exercises/:id/status | A | status | - | exercise
DELETE /api/exercises/:id | AT | - | - | exercise
GET /api/exercises | Public | - | P, search, category, difficulty, view | exercises
GET /api/workouts/public | Public | - | P, search, category, difficulty | workouts
GET /api/workouts/public/:id | Public | - | - | workout
GET /api/workouts/admin | A | - | P, search, category, difficulty, status, approvalStatus | workouts
GET /api/workouts/admin/:id | A | - | - | workout
GET /api/workouts/me | T | - | P, search, category, difficulty, status, approvalStatus | workouts
GET /api/workouts/me/:id | T | - | - | workout
GET /api/workouts/pending | A | - | P, search, category, difficulty, status, approvalStatus | workouts
GET /api/workouts/approved | AT | - | P, search, category, difficulty, status, approvalStatus | workouts
GET /api/workouts/:id | ATM | - | - | workout
POST /api/workouts | AT | Workout | - | workout
PUT /api/workouts/:id | AT | Workout | - | workout
PATCH /api/workouts/:id/submit | AT | - | - | workout
PATCH /api/workouts/:id/withdraw | AT | - | - | workout
PATCH /api/workouts/:id/re-review | AT | - | - | workout
PATCH /api/workouts/:id/review | A | Review | - | workout
PATCH /api/workouts/:id/status | A | status | - | workout
DELETE /api/workouts/:id | AT | - | - | workout
GET /api/workouts | ATM | - | P, search, category, difficulty | workouts
PATCH /api/workouts/:id/image | A | image | - | workout
GET /api/diet-plans/public | Public | - | P, search, category, view | dietPlans
GET /api/diet-plans/public/:id | Public | - | - | dietPlan
GET /api/diet-plans/admin | A | - | P, search, category, status, approvalStatus | dietPlans
GET /api/diet-plans/admin/:id | A | - | - | dietPlan
GET /api/diet-plans/me | T | - | P, search, category, status, approvalStatus | dietPlans
GET /api/diet-plans/me/:id | T | - | - | dietPlan
GET /api/diet-plans/pending | A | - | P, search, category, status, approvalStatus | dietPlans
GET /api/diet-plans/approved | AT | - | P, search, category, status, approvalStatus | dietPlans
GET /api/diet-plans/:id | AT | - | - | dietPlan
POST /api/diet-plans | AT | Diet | - | dietPlan
PUT /api/diet-plans/:id | AT | Diet | - | dietPlan
PATCH /api/diet-plans/:id/submit | AT | - | - | dietPlan
PATCH /api/diet-plans/:id/withdraw | AT | - | - | dietPlan
PATCH /api/diet-plans/:id/re-review | AT | - | - | dietPlan
PATCH /api/diet-plans/:id/review | A | Review | - | dietPlan
PATCH /api/diet-plans/:id/status | A | status | - | dietPlan
DELETE /api/diet-plans/:id | AT | - | - | dietPlan

## Public SEO and image delivery

### Gym website

The existing `GET /api/settings` returns the existing public branding fields plus these SEO fields. `GET /api/settings?view=seo` projects only the nine fields below and eligible image variants. The default view is `full`. Use `PUT /api/settings` for partial updates with an active verified administrator's bearer token, as JSON or multipart form data. All write responses remain non-cacheable.

| Field | Input and defaults |
| --- | --- |
| seoTitle | Plain text up to 100 characters. Defaults to an empty string. |
| seoDescription | Plain text up to 300 characters. Defaults to an empty string. |
| businessName | Alias for gymName, 2 to 100 characters. |
| publicContactEmail | Alias for email, up to 254 characters. |
| publicPhone | Alias for phone, up to 30 characters containing 7 to 15 digits and optional formatting. |
| websiteUrl | HTTPS origin, with an optional trailing slash. No credentials, custom ports, IP addresses, path, query or fragment. |
| socialShareImage | Permanent HTTPS URL without query or fragment, or one file part named socialShareImage. JPG, PNG or WebP, up to 4 MiB and 32 million decoded pixels. |
| whatsappNumber | International number with 7 to 15 digits and optional leading +. Spaces, parentheses and hyphens are stripped. |
| socialMediaLinks | Object mapping supported names to HTTPS profiles on the matching network. Use a JSON object string in multipart requests. Supported keys are facebook, instagram, youtube, linkedin, tiktok, x, twitter, threads and pinterest. |

Send an empty string for optional text or `{}` to clear the gym's social links. A supplied links object replaces that entire object. Conflicting values for a field and its alias return 400. The aliases share existing storage. The full public reset restores these defaults. The splash-only reset leaves them intact. Neither operation resets software marketing or payment details.

Example of a compact gym response

```json
{
  "success": true,
  "settings": {
    "businessName": "Lakeview",
    "publicContactEmail": "hello@example.org",
    "publicPhone": "+15551234567",
    "seoTitle": "Lakeview Gym",
    "seoDescription": "Gym hours and facilities",
    "websiteUrl": "https://gym.example.org",
    "socialShareImage": "https://cdn.example.org/cover.jpg",
    "whatsappNumber": "+15551234568",
    "socialMediaLinks": { "instagram": "https://www.instagram.com/lakeview/" }
  }
}
```

### Sitemap data

`GET /api/settings?view=sitemap` returns `{"success":true,"urls":[{"loc":"https://gym.example.org/"}]}` when websiteUrl matches a configured HTTPS FRONTEND_URL origin. With no websiteUrl the sole configured HTTPS origin can be used. Otherwise urls is empty. No host is inferred from request headers. The frontend currently has one addressable public page. Omit lastmod for that composite page because a settings update cannot reliably date all of its sections. API URLs, in-app tabs, dashboard pages, tokens and unpublished records are excluded. The frontend owns sitemap XML.

### Software marketing

`GET /api/settings/marketing` returns `{ success, settings }` for ManeForge Gym software. `PUT /api/settings/marketing` accepts partial JSON from a verified administrator. This independent software record never inherits gym contact information. Unknown fields and invalid values return 400. Authentication failures return 401 or 403. The fields are businessName (required when supplied, 1 to 100 characters, default ManeForge Gym), seoTitle (100), seoDescription (320), websiteUrl (HTTPS origin), socialShareImage (permanent HTTPS URL), publicContactEmail (254), publicPhone and whatsappNumber (7 to 15 digits with optional leading +), and socialMediaLinks (an array of up to ten HTTPS links). Use empty strings or an empty array to clear optional values. updatedAt is read-only and absent before first save. It dates this record only.

### Public lists and caching

* `/api/gallery`, `/api/plans`, `/api/trainers` and `/api/trainers/public` accept `?page=1&limit=20`. Supplying either enables paging. Use positive integers, limit at most 100 and offset at most 10,000. The additional pagination object contains page, limit and hasMore. totalImages and totalTrainers count returned items. Omitting both parameters preserves complete lists.
* Exercise and diet public lists accept optional `view=summary` for cards. Exercise cards omit instructions, safety tips and review flags. Diet cards include only names within meals and omit review fields. Fetch details by ID before rendering full instructions or ingredients. Existing page totals continue to cover all eligible results. Workout previews include exerciseCount and validate linked exercises.
* Eligible versioned Cloudinary images include imageSources on gallery, trainer and fitness items. Gym settings use the image field plus a Sources suffix, including socialShareImageSources. Marketing reads may also include socialShareImageSources. Each entry has width (maximum requested) and url. The widths are 320, 640, 960 and 1440 pixels. Choose a size for the rendered slot and pixel density. Keep the original URL as fallback. Local, signed, unversioned, transformed and other external URLs do not receive generated variants.
* Successful anonymous public content reads support ETag and If-None-Match. On 304 reuse the stored body. Revalidate before reuse. Concurrent reads may share public database work. Send public requests without credentials to use HTTP caching. Cookie and Authorization requests, writes, errors, account endpoints and private resources use no-store. Keep private responses out of client and service worker caches.
