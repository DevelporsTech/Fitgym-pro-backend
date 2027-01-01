# FitGym Pro backend SEO review

## Scope and decisions

The backend currently serves one gym per deployment. The React frontend uses in-memory page navigation in App.jsx. Its index.html has a static title and App.jsx changes the document title after startup. There is no article management client, article collection, stable article route or sitemap generator in the reviewed frontend. This release adds public data for the website and leaves the website responsible for crawlable HTML.

The existing gym record remains the source for gym branding and contact details. The new gym SEO fields are optional. The public serializer fills defaults for existing documents. The software marketing record uses a separate collection and a fixed software key, with its own admin endpoint and no fallback to customer data. A deployment's verified administrators manage its configuration. A shared vendor site should use its own deployment and administrators. Introduce a platform permission before granting software access in a multi-customer deployment.

No blog service, HTML editor, HTML passthrough or duplicate XML sitemap was added. Treat all metadata as text and escape it for its HTML or JSON context. If a CMS is introduced later, define public article paths and a publishing workflow first. Only published content with a stable canonical URL should enter the sitemap.

## Delivery changes

| Area | Implementation and limits |
| --- | --- |
| Gym settings | Projected lean read instead of a database upsert for each visitor. The compact SEO and sitemap views omit unrelated branding, chatbot and payment data. A public update now uses one upsert in the ordinary case. |
| Plans, trainers and gallery | Explicit public projections, visibility filters and deterministic order with an ID tie-break. Existing requests still return complete collections. Paged clients request one extra record for hasMore and avoid a count. |
| Exercise and diet cards | Optional compact projections. A partial first or later nonempty page infers the exact total without a count. A full page or empty later page still needs a count. |
| Workout previews | Load review, age, difficulty and change evidence for linked exercises instead of full exercise instructions. Accurate totals still require eligibility checks over matching candidates. Hiding or editing a dependency can make its workout unavailable. |
| Images | Return unsigned delivery variants only for versioned image uploads in the configured Cloudinary cloud. Original URLs and bytes remain intact. The generated URLs use automatic format and quality selection and limit width. No API keys, separate asset IDs or upload responses are included. A public delivery URL necessarily identifies its public asset. |
| Cache | Anonymous public content uses ETags and mandatory revalidation. The server can share a bounded number of in-flight queries. Mutation responses invalidate pending work. No completed result is kept in a process-local TTL cache. Sequential revalidation still queries MongoDB and a 304 saves body transfer. |
| Private data | All API responses carry X-Robots-Tag noindex and nofollow. Authentication and role checks enforce access. Responses with Authorization or Cookie, private resources, errors and mutations stay no-store. Search indexing directives alone cannot restrict access. |

The image delivery strategy follows [Cloudinary image optimization guidance](https://cloudinary.com/documentation/image_optimization). The HTTP policy uses the [Cache-Control revalidation semantics](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control). The indexing header applies to API responses as described in [Google's robots directives](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag). Keep it off public frontend HTML.

## MongoDB review

The existing unique gym key and marketing document ID cover settings lookup. These schema declarations align the default public query predicates with their sort order. They are candidates for deployment review.

| Collection | Ordered keys |
| --- | --- |
| Plans | status, price, _id |
| Trainers | status, name, _id. Employment eligibility remains an additional filter. |
| Gallery | status, displayOrder, createdAt, _id |
| Exercises | status, approvalStatus, ageSuitability, name, _id |
| Workouts and diet plans | status, approvalStatus, ageSuitability, createdAt descending, _id descending |

No production index was created, changed or dropped. Production autoIndex and autoCreate remain disabled. Review existing index inventory and execution plans on representative data before approving index creation. The shorter gallery ordering index overlaps the new index. Measure usage before considering removal. Escaped substring searches can still scan matching records. No production latency or search ranking improvement was measured.

## Frontend integration

1. Choose the right source. Gym pages can reuse the existing settings response, or request `/api/settings?view=seo` during server rendering or prerendering. The software site should read `/api/settings/marketing`. Update the frontend settings allowlist and admin forms to retain the new fields. Keep the startup splash cache limited to its existing branding allowlist.
2. Render a unique title, meta description, canonical link, Open Graph and social card fields into initial public HTML. Use the verified site origin and a permanent absolute image URL. Escape all fields. Keep the client title logic consistent after hydration and revalidate generated pages after edits. Add suitable ExerciseGym or Organization JSON-LD using only visible, verified public details.
3. Build the gym sitemap on the website host from `/api/settings?view=sitemap`. Only the configured public root currently has a stable URL. Omit lastmod when the time of a significant page change is unknown. The settings timestamp can change for private payment updates and misses gallery and library changes. The software endpoint's updatedAt describes the marketing record only. Use a trustworthy page build or content history for other dates. Follow [Google's sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
4. Introduce real browser routes and ordinary links before listing library detail pages. Never emit authentication, guardian token, dashboard, member or API URLs. Keep authenticated HTML private and non-indexable.
5. Use anonymous requests for public content. Revalidate stored responses and treat 304 as reuse of the prior body. Exclude protected calls from service worker caches. Request bounded pages for gallery, plans and trainers and request `view=summary` for exercise and diet cards. Continue loading detail endpoints for full instructions.
6. Select a Cloudinary variant that fits the rendered slot and device density. Provide width and height, meaningful alt text, appropriate sizes and an original URL fallback. Lazy-load offscreen images. Avoid lazy-loading a visible hero image. Verify allowed transformations and social image previews with the target Cloudinary account before release.

See [API_DOCUMENTATION.md](API_DOCUMENTATION.md) for the complete input formats and response keys.

## Verification

All 43 tests passed under Node 24. All 116 JavaScript files passed syntax checks. The tests also confirm that public settings reads issue no upsert and that an empty first page needs no count query. See [deployment readiness](DEPLOYMENT_READINESS.md) for the full route check, frontend metadata behavior and outstanding hosted tests.

The backend suite uses a temporary MongoDB replica set with fictional accounts, mock delivery providers and fixture images. It covers authentication, private responses, role isolation, settings persistence, image decoding, pagination, visibility, cache revalidation and invalidation. Syntax checks covered all backend JavaScript files. No production database, migration, credentials or deployment were involved. No live CDN or search indexing test was performed.
