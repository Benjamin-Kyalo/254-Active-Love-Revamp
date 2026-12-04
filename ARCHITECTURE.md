# Architecture and data flow

## Local-first design

```text
Browser (React/Vite website) ── /api/* ───────► Django REST Framework
Browser (React/Vite studio)  ── /api/studio/* ─► Django auth/sessions + DRF
                                                  ├── PostgreSQL 254_revamp (source of truth)
                                                  └── Supabase Storage (private review bucket → public bucket after approval)
```

Django serves the production React build from `frontend/dist` and falls back to `index.html` for client-side routes, including `/studio`. During development, the studio runs on the Vite dev server at <http://127.0.0.1:5173/studio>, and Vite proxies `/api` (including `/api/studio/`) to Django. Django Admin is removed; `/admin/` returns 404.

## Declared stack

| Item | Value |
| --- | --- |
| Backend language | Python 3.13 |
| Backend framework | Django 6.1 + Django REST Framework 3.18 |
| Frontend language | JavaScript / JSX |
| Frontend framework | React 19 |
| Build tool | Vite 8 |
| Styling | CSS3 / HTML5 |
| Database | PostgreSQL 18 |
| Main database name | `254_revamp` |
| Database driver | psycopg 3 |
| File storage | Private Supabase review bucket; approved published files copied to the public bucket |
| Tests | Django test runner, pytest, Vitest (studio API tests replace Django Admin template tests) |
| Image handling | `Pillow` for studio logo/favicon uploads |
| CMS | Custom React studio at `/studio`, using Django auth/sessions and `/api/studio/` endpoints |

No new technologies were added; the studio reuses the existing React/Vite, Django and Django REST Framework stack.

## Layer classification

```text
backend/
├── api/            Public API endpoints, serializers, views and storage
├── config/         Django settings, environment loading and URL routing
├── site_api/       Database models, studio API endpoints, context processor and tests
├── media/          Uploaded and generated assets
├── scripts/        Repeatable branding tools
└── manage.py
frontend/
├── src/            React pages, components, studio UI and styles
├── public/         Static public files
└── dist/           Generated production bundle
```

Django Admin templates and admin CSS are no longer used.

| Layer | Files | Responsibility |
| --- | --- | --- |
| Frontend | `frontend/src/` | Pages, navigation, forms, filters, studio UI, theme variables and logo rendering |
| Frontend build | `frontend/`, `frontend/dist/` | Vite source config and generated production bundle |
| Backend | `backend/` | Top-level container for all server-side code and assets |
| APIs | `backend/api/` | Public read endpoints, validated form endpoints and approved storage upload |
| Django config | `backend/config/` | Settings, environment loading and URL routing |
| Database/CMS | `backend/site_api/` | Models, studio endpoints, context processor, migrations and tests |
| Studio API | `/api/studio/` via `backend/api/` | Session login/logout, manifest, dashboard, read-only audit logs, CRUD, bulk actions, global search, staff-only page preview, upload and password change |
| Studio UI | `frontend/src/` | React CMS at `/studio`; role-aware navigation and actions, global search, audit logs, record/page previews, content management, bulk actions, private media review and password change |
| Database | PostgreSQL `254_revamp` | Source of truth for CMS, themes, brand assets and submissions |
| Assets | `backend/media/`, `private_archive/media_archive/` | Brand assets are public-ready; historical archive media stays outside the public media root pending individual consent and safeguarding review |
| Brand tooling | `backend/scripts/prepare_brand_assets.py` | Repeatable conversion of the supplied logo into publishable transparent assets |
| Storage | Supabase Storage | Private review bucket for pending uploads; public bucket only for approved assets deliberately published |
| Documentation | `README.md`, `ARCHITECTURE.md`, `COMMANDS.md` | Layer classification, data flow and command paths |

## Theme and brand flow

`Theme` and `BrandAsset` are studio-managed records. Exactly one of each is active. The public endpoints `/api/themes/active/`, `/api/brand/active/`, `/api/settings/` and `/api/ui-strings/` are loaded before React renders; the theme sets CSS custom properties on `document.documentElement`, the brand replaces the header/footer logo and browser icon, SiteSettings supply organisation identity, and UI strings supply interface copy. The active theme, brand assets, site URL and UI strings are managed in the studio and applied across the platform. Navigation, search, filter, category, status and link icons use one local inline SVG component. The Studio has a single Overview dashboard at `/studio`, a role-aware sidebar, global search, an admin-only audit trail at `/studio/logs`, record previews and staff-only page preview. Its visual language follows the same evergreen, gold and white organisational identity as the public website without duplicating the public page layouts. Django Admin is removed and `/admin/` returns 404.

## Database model groups

### CMS and settings
- `Page` + `PageSection` — public page copy and editorial blocks.
- `SiteSetting` — small confirmed strings such as the organisation name, slogan, tagline and safeguarding note.
- `UiString` — editable runtime interface labels and messages for the public site and studio, exposed at `GET /api/ui-strings/`.
- `Theme` — studio-managed colour palette mapped to frontend CSS variables.
- `BrandAsset` — uploaded logo, favicon, alt text and wordmark choice.
- `StudioLog` — append-only audit entry for studio actions, with user, timestamp, action, resource, record and change details.
- `MediaAsset` — record of the media object path, content type, alt text and safeguarding decision. Pending assets retain a non-resolving placeholder URL until publication; authenticated Studio detail requests can obtain a short-lived private preview URL.

### Connected programme records
- `Activity` — dated activity record.
- `Contribution` — verified support record; links to activities.
- `Report` — published document; links to activities and contributions.
- `FieldNote` — story; links to activities, contributions, reports and optionally a Home Visit.
- `HomeVisit` — area-level visit story for the public "Homes we have visited" section, with visit date, memory, support focus, photo, separate consent and safeguarding fields, and a featured flag. It never stores a street address or coordinates.
- `SupportRequest` — current practical need.
- `VolunteerOpportunity` — published way to serve.
- `TeamMember` — structured team card with name, role, description and a `photo` URL that must match a published, safeguarding-approved image in Media Assets.

These links are editable in the studio, so a Field Note can point to the activity it describes, the contributions involved, the report that documents it and the home visit it came from.

### Forms
- `Enquiry`, `NewsletterSubscriber`, `VolunteerInterest`, `SupportOffer`.

All form endpoints validate required fields, require explicit consent, use a hidden honeypot field and apply a simple per-IP rate limit.


## Studio access model

The Studio uses Django staff accounts and named groups: Studio Administrator, Content Editor, Finance & Reporting, Safeguarding Reviewer and Read-only Viewer. The role setup command creates the groups; administrators must assign actual staff accounts based on organisational responsibilities. Once the groups are configured, unassigned staff accounts are denied Studio access by default. Permissions are enforced by Django on each endpoint, not merely by hiding frontend controls.

- Content Editors manage agreed public content but cannot approve safeguarding or access private submissions by default.
- Finance & Reporting manages contributions and reports, with only the related reference content needed for that work.
- Safeguarding Reviewers can read reviewable content and change only the safeguarding approval field.
- Read-only Viewers can view selected content resources without seeing private submissions or donor details.
- Studio Administrators and Django superusers have full administrative access.

## Safeguarding gate

Every public content model inherits:

- `status` (`draft`, `published`, `archived`)
- `safeguarding_approved` (boolean)

Public API querysets call `.public()`, which requires **both** `status = published` and `safeguarding_approved = true`. A draft or unapproved record is never exposed even if its slug is known. Team Members additionally require `is_active = true`; the eight structured records are seeded from `backend/site_api/fixtures/team_seed.json`, and no hard-coded team HTML remains. The staff-only full-page preview can show drafts and unapproved records to authenticated staff, but it does not change the public gate.

Public image fields on pages, activities, Field Notes, support requests, home visits and team members must reference an image in Media Assets that is both published and safeguarding-approved. Images embedded in page-section HTML are checked against the same allow-list. Team portraits use an approved Media Asset URL rather than a direct local file upload. A home visit is public only when it is also `consent_confirmed = true`.

The upload form at `/studio/upload` requires confirmation that the file may be stored and submitted for review. That confirmation is not publication approval. Files identified as containing children's faces are rejected from this public-media workflow. Accepted files are uploaded to a private review bucket and remain draft/unapproved. An authorised reviewer can inspect a short-lived signed preview and approve eligible media. An authorised publisher must separately publish the approved record; only then is the object copied into the public bucket. When approval is revoked, a published media record is edited or unpublished, or the record is deleted, the matching managed public object is removed before the database change is accepted. Bulk demotion is disabled for Media Assets so this cleanup cannot be bypassed. Historical archive files remain in `private_archive/media_archive/` for manual review and are not mounted as public media. Migrations `0009`–`0011` disable unverified seeded media and clear unverified team portraits.

**Administrator override.** A Studio Administrator or Django superuser can explicitly override a blocked publication or media safeguarding approval from the list, record form or Home Visits manager. The override requires a written reason and a separate confirmation, applies only to the selected records, and creates a `StudioLogAction.OVERRIDE` audit entry. It does not change the ordinary role checks for anyone else or hide the underlying flag; for example, `contains_children_faces` remains recorded after an override.

**Review is separate from publication.** New public content must be created as a draft. Approval and publication are separate requests; a single update cannot approve and publish content together. Editing an already-approved public record automatically revokes its approval and returns a live record to draft. Page-section creation, editing or deletion also returns the parent page to draft and clears its approval, requiring a fresh review. Bulk approval of an inconsistent legacy published record similarly returns it to draft. This prevents an edit or review action from silently making changed material public.

## Supporter experience

The launch experience is public-first: visitors can browse the website, submit volunteer interest, make support or donation enquiries, contact the organisation and subscribe to updates without creating an account. Optional supporter accounts are a later, opt-in stage and must remain separate from staff/Studio accounts. They should only be introduced when contribution verification, identity matching, account recovery, privacy and support processes are ready. No payment gateway or supporter login has been activated in this local-first implementation.

## API endpoints

Public website routes remain compatible with the existing site. New read-only public APIs expose Team Members (`/api/team/`), home visits (`/api/home-visits/`) and editable UI strings (`/api/ui-strings/`); organisation identity, slogan and tagline come from `/api/settings/`. Visit detail pages are served by React at `/homes-we-visit/<slug>/`.

Studio CMS (`/api/studio/`, Django session-authenticated):

- Session login and logout
- Manifest and dashboard data, including recent audit activity
- Read-only audit logs (`GET /api/studio/logs/`) filtered by action, resource and search text
- CRUD and bulk actions for managed records, including Team Members, Home Visits and UI Strings
- Administrator override (`POST /api/studio/override/`) for blocked publication or media approval, with a required reason and audit logging
- Global studio search (`GET /api/studio/search/?q=…`) with at least two characters and up to five results per resource
- Staff-only page preview (`GET /api/studio/preview/<slug>/`) backed by the studio UI at `/studio/preview/<slug>`
- Asset upload (studio UI at `/studio/upload`)
- Password change

Read:
- `GET /api/pages/`, `/api/pages/<slug>/`
- `GET /api/settings/`
- `GET /api/themes/active/`
- `GET /api/brand/active/`
- `GET /api/field-notes/` (`search`, `category`, `year`, `activity`, `visit`)
- `GET /api/field-notes/<slug>/`
- `GET /api/home-visits/` (`search`, `area`, `year`, `theme`)
- `GET /api/home-visits/<slug>/`
- `GET /api/activities/` (`search`, `category`)
- `GET /api/support-requests/` (`search`, `category`)
- `GET /api/volunteer-opportunities/` (`search`)
- `GET /api/contributions/` (`search`, `type`)
- `GET /api/reports/` (`search`)
- `GET /api/team/` (published, safeguarding-approved, active records only)

Write:
- `POST /api/enquiries/`
- `POST /api/newsletter/`
- `POST /api/volunteer-interests/`
- `POST /api/support-offers/`

SEO:
- `/sitemap.xml`
- `/robots.txt`

## Supabase adoption path

Phase 1 — **local testing (now)**:
Local PostgreSQL holds application and content records. Supabase values in `backend/.env` remain blank until real credentials and both buckets are configured. Uploads are disabled with a clear configuration message until secure storage is ready.

Phase 2 — **private media review and approved publishing**:
Configure both a private review bucket and a public published-assets bucket. The Studio upload route stores new assets privately and returns a short-lived signed preview to authorised reviewers. The public bucket receives a copy only after safeguarding approval and a separate publication action. The service-role key stays server-side; no Supabase key is sent to the browser.

Phase 3 — **optional hosted expansion**:
The agreed supporter model is hybrid. Public visitors can donate, volunteer, submit enquiries and receive updates without registration. Optional supporter accounts are a later stage, not required for launch. Django remains the only application authentication authority initially; supporter accounts, if introduced, must be separate from staff Studio identities, verified, privacy-scoped and limited to each supporter’s own records. Supabase Auth or hosted PostgreSQL should be considered separately only if there is a demonstrated operational need.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_SSLMODE` | Native PostgreSQL connection |
| `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` | Django runtime |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_REVIEW_BUCKET` | Supabase private review and approved public storage |
| `VITE_API_BASE_URL` | Optional frontend API override when not using the Vite proxy |

Secrets are read from `.env`, which is gitignored. `.env.example` contains placeholders only; the Supabase entries in `backend/.env` remain placeholders until real credentials are supplied.

## Still awaiting organisation confirmation

- Founding story and verified historical details.
- Official email and physical address; the phone/WhatsApp number is already published from the previous website.
- Registered name/number and governing document details, if they are to be published.
- Verified payment details, if financial giving is to be enabled.
- Real Field Notes, activity records, contributions and reports; the four existing notes are published and approved, but real activity, contribution and report records are still needed.
- Written consent records for archive media, if the organisation wants those kept outside the website.
- Whether Supabase Auth will be adopted later.
