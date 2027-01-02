# ManeForge Gym release verification

## Membership and exercise color update

The current design uses green (#4D7C0F) in light mode and Electric Lime (#C6FF00) in dark mode. Standard plan buttons use colored text and outlines on the card background. Only the popular membership plan uses a solid accent fill. The exercise actions follow the selected palette too. The larger lion and two-mode switch remain in place.

All 15 frontend unit tests, lint and the production build passed after the palette change. The browser check covered three plans and exercise actions in both modes, plus navbar sizing at six widths. The deployment identifiers and Lighthouse results below document the earlier logo release.

## Earlier deployment of the enlarged logo

The existing [Cloudflare Worker](https://fitgym-pro-frontend.arainumarfarooq40.workers.dev/) serves the frontend from [commit ad4c75a](https://github.com/DevelporsTech/FitGym-Pro-frontend/commit/ad4c75af7f24b2fb9101aa16cd130e7ef0cc4b0b) on main. [Workers Builds succeeded](https://github.com/DevelporsTech/FitGym-Pro-frontend/runs/165036996866). Wrangler reported version `e0045f7a-3061-4d07-9058-978313837849` at 100% traffic.

The release used the existing domain and Vercel API. No backend deployment, domain change or production migration took place. The last release touched seven frontend files.

- `src/components/Navbar.jsx` increases the logo size without raising the navbar.
- `src/components/Plans.jsx` and `src/components/ExerciseSection.jsx` use the same high-contrast action style.
- `src/context/ThemeContext.jsx`, `src/utils/appearance.js` and `src/index.css` share brand color variables and set contrasting foregrounds for both modes.
- `scripts/browser-smoke.mjs` covers the two card types, appearance toggle, responsive dimensions and library headings.

### Production browser checks

The live page loaded the release JavaScript `index-DeJ-koL-.js`, stylesheet `index-d-ltKiKi.css` and the administrator's Cloudinary logo. At 390 and 1440 pixels, the main button alternated between the two modes on four successive clicks. A saved choice survived a refresh and an operating system appearance change. The gym name appeared next to the logo. The hero retained the administrator's saved image and text without the location.

All three published membership cards and the Explore Exercises button rendered #C6FF00 with #0A0B08 text in both modes. The Diet Plan and Workout labels rendered #FFFFFF. Read-only browser checks returned HTTP 200 for settings, chatbot status, plans and the public diet plan and workout libraries. No CORS or runtime errors occurred in that pass. Earlier network requests intermittently failed and succeeded on retry.

## Local changes

New installations default to dark mode, Electric Lime (#C6FF00) and dark button text. Light mode uses #4D7C0F and white button text. The final frontend supports Light and Dark only. An old browser preference for system mode falls back to the administrator's default. A legacy server policy for system mode uses dark until the administrator chooses light or dark. A visitor's choice persists through reload and logout. Admin Settings can set the site default, lock switching, preview both palettes, change colors, save and reset. Resetting appearance alone preserves the gym logo, hero copy and other settings.

The navbar pairs the configured name with a 64-pixel lion on phones and a 72-pixel lion from 640 pixels up. Its height remains 73 pixels. All plan Join Now buttons and exercise library actions use the dark palette primary and a contrasting foreground in either mode. The popular badge remains separate. Each press swaps between Light and Dark. Only those two choices are available in Admin Settings. Diet Plan and Workout use white heading text in both modes. The homepage fallback uses the supplied gym photograph, responsive AVIF sizes and real navigation controls. The hero omits the location. The default homepage copy is “Build Strength. Stay Fit.” and the default splash line is “Train Like a Beast. Rise Like a King.” Existing custom copy and images take precedence.

### Changed areas

| Project | Main files and purpose |
|---|---|
| Frontend | `src/utils/appearance.js`, `src/context/ThemeContext.jsx`, `src/context/useTheme.js`, `src/context/GymContext.jsx`, `src/components/ThemeSwitch.jsx`, `src/index.css` and `index.html` control the initial theme, saved choices, accessible colors and mode changes. |
| Frontend | `src/admin/AppearanceSettings.jsx`, `Settings.jsx` and the public, authentication, admin, trainer and member components use the shared palettes. Includes reports, charts, navigation, forms, notifications, chatbot, splash and password recovery. |
| Frontend | `src/components/Hero.jsx`, `Navbar.jsx`, `src/utils/siteMetadata.js`, `src/utils/splash.js`, `public/manifest.webmanifest`, the favicon, logo, gym photo and responsive files under `public/images` supply the visual branding. |
| Backend | `models/Settings.js`, `utils/appearance.js`, `controllers/settingsController.js` and `controllers/chatbotController.js` validate settings and provide public defaults. Updated public naming in marketing defaults, chatbot responses, notifications and email templates. |
| Verification | `test/api.test.js`, frontend `scripts/appearance-flows.mjs`, `scripts/integration-flows.mjs`, `scripts/browser-smoke.mjs`, `scripts/splash.test.mjs` and both API guides cover settings, colors, access and rendering. |

## Existing branding and release notes

The full public settings route, chatbot settings and frontend startup cache recognize the old #f97316 default for a gym named ManeForge Gym, case-insensitively. The translation covers the primary accent, splash loading color and chatbot accent. It also handles a previously saved appearance object. Other gym names and other custom accents retain their own values. Status colors remain distinct. Internal identifiers, existing domains, auth and database connection settings are unchanged.

The latest read-only production check returned #C6FF00, light as the administrator-selected default, #4D7C0F as the light primary, #C6FF00 for splash loading and user switching enabled. The separate chatbot status route reported enabled and #C6FF00. No backend deployment was required for this frontend release.

No live document was edited. For a separately approved data change, `scripts/maneForgeBranding.js` requires the verified settings document ID in `MANEFORGE_SETTINGS_ID` and the existing server database environment. Run `node scripts/maneForgeBranding.js` to inspect the proposed changes. Check the target and all proposed fields, including any matching legacy hero copy. Only after approval and a backup, `MIGRATION_BACKUP_CONFIRMED=true` and the explicit `--apply` flag allow a guarded single-document write. Skip this step to retain existing copy. The app never runs this script on startup.

## Local verification

- The backend passed 53 tests using an isolated temporary MongoDB instance. The suite checks admin authorization, malformed palettes, preservation of unrelated settings and legacy records, public settings and the optional update planner.
- The frontend passed all 15 unit tests, the browser smoke suite and a Vite production build. Lint exited successfully with 51 existing warnings. Both repositories passed `git diff --check`. The entry script was 256.00 kB (80.86 kB gzip) and CSS was 84.45 kB (15.34 kB gzip).
- Before the last button and logo sizing changes, the local integration suite made 446 requests against Express using fictional records, captured email and simulated media storage. It checked 61 screens and states in both themes at 360 and 1440 CSS pixels, including public pages, registration, OTP, password recovery, an invalid guardian link, the admin and trainer menus and two member account types. It exercised the theme lock and reset, two-mode switching, reload, keyboard navigation, payment approval, membership requests, attendance, assignments, uploads and splash behavior. The suite samples the main flows. Individual dialog and data combinations may vary.
- Targeted browser tests with the final build and two fictional plans covered the new button colors, enlarged logo, the two library titles and navbar name. The homepage checks used a saved legacy orange setting and verified both mode colors, logo loading, hero copy and horizontal fit at 320, 390, 768, 1024, 1280 and 1440 pixels. The test harness runs with `node scripts/browser-smoke.mjs --appearance-preview`. For the full browser suite, use `CHECK_APPEARANCE=1` with `npm run test:integration` in the frontend checkout configured for isolated testing.
- No production write tests, email deliveries, media uploads or database migrations were run. No credentials or environment files were committed. Google PageSpeed Insights field data was not measured.

## Lighthouse measurements

Lighthouse 13.0.1 ran against the public Cloudflare homepage in headless Chrome with a fresh profile each time. All six final reports loaded the release script and returned HTTP 200 for public settings. The comparison uses three runs per device for each listed release. Each reported metric is its own median.

| Hosted release | Device | Performance runs | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---:|---:|---:|---:|
| Earlier rebrand 09db466 | Mobile | 64, 80, 75 | 75 | 96 | 100 | 100 |
| Latest ad4c75a | Mobile | 63, 77, 69 | 69 | 100 | 100 | 100 |
| Earlier rebrand 09db466 | Desktop | 93, 93, 92 | 93 | 96 | 100 | 100 |
| Latest ad4c75a | Desktop | 92, 94, 90 | 92 | 100 | 100 | 100 |

| Latest device | First contentful paint | Largest contentful paint | Cumulative layout shift | Total blocking time | Speed index |
|---|---:|---:|---:|---:|---:|
| Mobile | 1.68 s | 2.06 s | 0.008 | 1,124 ms | 6.42 s |
| Desktop | 0.54 s | 0.63 s | 0 | 95 ms | 2.66 s |

**Performance acceptance remains open.** Neither hosted median reached the 95 mobile or 96 desktop target. All six final runs passed the automated contrast audit. The first paint, largest paint and layout shift medians met their targets, but mobile blocking time was well above the 150 ms goal. The mobile reports show long tasks in the entry script, style recalculation and layout while dynamic branding loads. The simulated mobile blocking time varied from 626 to 2,445 ms. The browser CPU benchmark also varied between runs. These results cannot isolate the effect of logo size or any single code change.

Local preview measurements were higher. A local preview of 09db466 measured 93 mobile and 98 desktop with 100 accessibility. The preview origin could not read the production settings and chatbot through CORS, so it exercised the fallback branding. The hosted runs are the relevant measurements for the live UI. The performance concern remains a separate investigation. A useful next measurement is a production trace of the initial render and the second render after settings arrive, with fixed CPU conditions and the same hosted branding.

The local review folder holds the six HTML and JSON reports with the prefix `lion-release` and the two latest screenshots named `mane-live-390.png` and `mane-live-1440.png`. They were excluded from the release.
