# Architecture and data flow

## Local-first design

```text
Browser (React/Vite website) ── /api/* ───────► Django REST Framework
Browser (React/Vite studio)  ── /api/studio/* ─► Django auth/sessions + DRF
                                                  ├── PostgreSQL 254_revamp (source of truth)
                                                  └── Supabase Storage (approved files only, when configured)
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
| File storage | Local media folder (`backend/media/`) |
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
| Studio UI | `frontend/src/` | React CMS at `/studio` on the Vite dev server (port 5173); login, dashboard with reference-palette accents, sidebar with local inline SVG icons, global search, read-only audit logs, record/page previews, Team Members, CRUD, bulk actions, upload and password change |
| Database | PostgreSQL `254_revamp` | Source of truth for CMS, themes, brand assets and submissions |
| Assets | `backend/media/` | Approved archive media, cleaned logo variants and favicon; gitignored locally |
| Brand tooling | `backend/scripts/prepare_brand_assets.py` | Repeatable conversion of the supplied logo into publishable transparent assets |
| Storage adoption | Supabase Storage | Optional public file hosting when credentials are configured |
| Documentation | `README.md`, `ARCHITECTURE.md`, `COMMANDS.md` | Layer classification, data flow and command paths |

## Theme and brand flow

`Theme` and `BrandAsset` are studio-managed records. Exactly one of each is active. The public endpoints `/api/themes/active/`, `/api/brand/active/`, `/api/settings/` and `/api/ui-strings/` are loaded before React renders; the theme sets CSS custom properties on `document.documentElement`, the brand replaces the header/footer logo and browser icon, SiteSettings supply organisation identity, and UI strings supply interface copy. The active theme, brand assets, site URL and UI strings (the `site_url` `SiteSetting`, exposed as `site_web_url`) are managed in the studio and applied to both the website and the studio. Navigation, search, filter, category, status and link icons use one local inline SVG component shared by the public site and studio; no icon package is installed. The studio has one Overview dashboard at `/studio`, with the sidebar as the single navigation, global search in the header, a read-only audit trail at `/studio/logs`, unsaved record previews in forms and staff-only full-page preview at `/studio/preview/<slug>/`. The dashboard accent colours are scoped to `.studio-dashboard` and taken from the supplied design reference; the public green/gold palette is unchanged. Django Admin is removed and `/admin/` returns 404.

## Database model groups

### CMS and settings
- `Page` + `PageSection` — public page copy and editorial blocks.
- `SiteSetting` — small confirmed strings such as the organisation name, slogan, tagline and safeguarding note.
- `UiString` — editable runtime interface labels and messages for the public site and studio, exposed at `GET /api/ui-strings/`.
- `Theme` — studio-managed colour palette mapped to frontend CSS variables.
- `BrandAsset` — uploaded logo, favicon, alt text and wordmark choice.
- `StudioLog` — append-only audit entry for studio actions, with user, timestamp, action, resource, record and change details.
- `MediaAsset` — local record of a Supabase object path, public URL, alt text and safeguarding decision.

### Connected programme records
- `Activity` — dated activity record.
- `Contribution` — verified support record; links to activities.
- `Report` — published document; links to activities and contributions.
- `FieldNote` — story; links to activities, contributions and reports.
- `SupportRequest` — current practical need.
- `VolunteerOpportunity` — published way to serve.
- `TeamMember` — structured team card with name, role, description, photo and active flag.

These links are editable in the studio, so a Field Note can point to the activity it describes, the contributions involved and the report that documents it.

### Forms
- `Enquiry`, `NewsletterSubscriber`, `VolunteerInterest`, `SupportOffer`.

All form endpoints validate required fields, require explicit consent, use a hidden honeypot field and apply a simple per-IP rate limit.

## Safeguarding gate

Every public content model inherits:

- `status` (`draft`, `published`, `archived`)
- `safeguarding_approved` (boolean)

Public API querysets call `.public()`, which requires **both** `status = published` and `safeguarding_approved = true`. A draft or unapproved record is never exposed even if its slug is known. Team Members additionally require `is_active = true`; the eight structured records are seeded from `backend/site_api/fixtures/team_seed.json`, and no hard-coded team HTML remains. The staff-only full-page preview can show drafts and unapproved records to authenticated staff, but it does not change the public gate.

The upload form at `/studio/upload` requires an administrator to confirm that the file is approved for publication and that the required permissions have been verified. It also records whether children's faces are visible, rather than blocking the upload.

## API endpoints

Public website routes are unchanged. New read-only public APIs expose Team Members (`/api/team/`) and editable UI strings (`/api/ui-strings/`); organisation identity, slogan and tagline come from `/api/settings/`.

Studio CMS (`/api/studio/`, Django session-authenticated):

- Session login and logout
- Manifest and dashboard data, including recent audit activity
- Read-only audit logs (`GET /api/studio/logs/`) filtered by action, resource and search text
- CRUD and bulk actions for managed records, including Team Members and UI Strings
- Global studio search (`GET /api/studio/search/?q=…`) with at least two characters and up to five results per resource
- Staff-only page preview (`GET /api/studio/preview/<slug>/`) backed by the studio UI at `/studio/preview/<slug>`
- Asset upload (studio UI at `/studio/upload`)
- Password change

Read:
- `GET /api/pages/`, `/api/pages/<slug>/`
- `GET /api/settings/`
- `GET /api/themes/active/`
- `GET /api/brand/active/`
- `GET /api/field-notes/` (`search`, `category`, `year`, `activity`)
- `GET /api/field-notes/<slug>/`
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
Local PostgreSQL holds everything. Supabase values in `backend/.env` remain blank until real credentials are supplied. The `/studio/upload` screen explains that configuration is needed and does not crash.

Phase 2 — **storage only**:
Add Supabase URL/keys and a public bucket. Approved images and reports are uploaded from `/studio/upload`. The returned public URL is stored locally and rendered by React. No Supabase key is sent to the browser.

Phase 3 — **optional hosted expansion**:
If the organisation later wants Supabase Auth or hosted Postgres, the React/Django boundary already keeps authentication and data access server-controlled. That change should be planned separately because it affects user accounts and data residency.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DB_SSLMODE` | Native PostgreSQL connection |
| `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS` | Django runtime |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | Supabase Storage |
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
