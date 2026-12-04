# 254 Active Love — website rebuild

A React + Vite frontend backed by Django REST Framework and a native PostgreSQL database. No Docker is used.

**Guiding message:** LOVE IN ACTION. *Love is more than a feeling. It shows up.* One visit. One smile. One child at a time.

## Project map

```text
254 Active Love Revamp/
├── backend/        Django project, APIs, CMS endpoints, auth/sessions and media
│   ├── api/        Public read/write API endpoints and storage handling
│   ├── config/     Django settings and URL routing
│   ├── site_api/   Database models, studio APIs and tests
│   └── scripts/    Repeatable branding tools
├── frontend/       React/Vite source, production build and the studio at /studio
└── docs at root    README.md, ARCHITECTURE.md and COMMANDS.md
```

| Area | Location | What it does |
| --- | --- | --- |
| **Frontend** | `frontend/src/` | React pages, navigation, forms, Field Notes filters and theme application |
| **Studio UI** | `frontend/src/` | Protected React CMS at `/studio` on the Vite dev server; dashboard, sidebar, global search, read-only audit logs, record/page previews, Team Members, visible category icons and theme-aware styling |
| **Frontend build** | `frontend/` | Vite build; production output goes to `frontend/dist/` |
| **Backend** | `backend/` | Django project, settings, studio APIs, auth/sessions, business rules and request handling |
| **APIs** | `backend/api/` | Public read APIs and validated form-write APIs |
| **Studio APIs** | `backend/api/` | `/api/studio/` endpoints: session login/logout, manifest, dashboard, audit logs, CRUD, bulk actions, global search, page preview, upload and password change |
| **Django config** | `backend/config/` | Settings, environment loading and URL routing |
| **Database/CMS** | `backend/site_api/` | Models, context processor and tests |
| **Database** | Native PostgreSQL `254_revamp` | Source of truth for pages, themes, brand settings, content records and submissions |
| **Assets** | `backend/media/` and `private_archive/media_archive/` | Brand assets are available to the site; historical archive images and videos are kept outside the public media directory pending individual review |
| **Brand tooling** | `backend/scripts/prepare_brand_assets.py` | Converts the supplied black-background logo into transparent header/footer marks and a favicon |
| **External storage** | Supabase Storage | Optional approved public files when credentials are configured |
| **SEO** | `backend/api/views.py` | `sitemap.xml` and `robots.txt` |
| **Documentation** | `README.md`, `ARCHITECTURE.md`, `COMMANDS.md` | Layer classification, data flow and exact command paths |

Request flow:

```text
Website: Browser → React/Vite → /api/*       → Django REST Framework → PostgreSQL
Studio:  Browser → React/Vite → /api/studio/ → Django sessions + DRF  → PostgreSQL
```

Public website routes and the public content gate are unchanged. Team Members are exposed publicly only when published, safeguarding-approved and active; the existing Our Story team HTML remains the fallback until structured records are added.

## Brand palette

| Role | Colour |
| --- | --- |
| Evergreen | `#174638` |
| Deep forest | `#12382D` |
| Forest shadow | `#0D3025` |
| Maize gold | `#E0B544` |
| Restrained coral accent | `#D75B43` |
| White and pale green surfaces | `#FFFFFF`, `#F2F6F2` |

The active **254 Active Love** palette uses evergreen, deep forest and maize gold, with restrained coral for selected emphasis. The same design tokens support the public website and Studio. The favicon and browser theme colour use the brand values.

## Typography

| Role | Font | Weights |
| --- | --- | --- |
| Headings, hero and statements | Barlow Condensed | 500, 600, 700, 800 |
| Body, navigation and buttons | Source Sans 3 | 400, 500, 600, 700 |
| Kickers, categories, dates and captions | IBM Plex Mono | 400, 500 |

Fonts load from Google Fonts via the import at the top of `frontend/src/styles.css`. The font stack is defined as `--font-heading`, `--font-body` and `--font-label`; local fallbacks are provided if the network is unavailable.

## Visual themes and brand

- **Studio → Visual themes**: add or edit colour palettes. Only one theme is active at a time; use **Activate selected** to switch the whole site.
- The active theme is served at `/api/themes/active/` and applied to the CSS variables on page load, so the website, studio, buttons, cards and Field Notes stay in sync.
- The active palette is **254 Active Love** (evergreen, deep forest, maize gold and white). **Deep Forest & Gold**, **Forest & Coral** and **Forest & Mineral** are available as alternatives.
- The studio uses one **Overview** dashboard at `/studio`; the sidebar is the single navigation. The studio header links to the website URL managed in **Site settings → Website URL**.
- **Studio → Home visits** (`/studio/visits`) groups visit stories by area, supports search and collapsible areas, and gives administrators a single place to add, edit, publish or delete a visit and upload or replace its photo. Photo uploads create a media record, request safeguarding approval and publish the file before attaching it to the visit.
- Sidebar sections and long record forms use collapsible groups, with open/closed state remembered for navigation. Published, draft, review, archived and rejected records keep distinct colours and status icons.
- The Studio uses the same evergreen, gold, white and restrained coral identity. Its layouts prioritise practical record management, role-aware actions and readable data rather than decorative dashboard cards.
- Navigation, filters, badges, states and section labels now show small inline SVG icons on the public site and in the studio, with no icon package or CDN.
- Active theme, brand assets and the site URL are managed in the studio and applied to both the website and studio.
- Django Admin is removed; `/admin/` returns 404. Use the studio at <http://127.0.0.1:5173/studio> instead.
- **Studio → Brand assets**: replace the logo, upload a separate favicon, edit the alt text and choose whether the wordmark appears beside the logo.
- The supplied organisation logo is active. It was prepared as brand marks for light and dark surfaces: `backend/media/brand/logo.png` (brand-ink text for light surfaces and the studio), `backend/media/brand/logo-footer.png` (white text for the dark footer) and `backend/media/brand/favicon.png` (rounded brand tile). The untouched uploads are kept as `logo-original-black.png` and `favicon-original-black.png`.
- Re-run `..\.venv\Scripts\python.exe scripts\prepare_brand_assets.py` from the `backend` folder to regenerate those files.
- The active brand is served at `/api/brand/active/` and updates the header, footer and browser icon in both the website and studio.
- Administrators can override a blocked publication or media approval from the same record or list view. The override requires a written reason and explicit confirmation, and is recorded in the Studio activity log. Normal role restrictions remain in force for everyone else.

## Stack

| Layer | Technology |
| --- | --- |
| Backend language | Python 3.13 |
| Backend framework | Django 6.1 + Django REST Framework 3.18 |
| Frontend language | JavaScript / JSX |
| Frontend framework | React 19 |
| Build tool | Vite 8 |
| Styling | CSS3 / HTML5 |
| Database | PostgreSQL 18, database `254_revamp`, on `127.0.0.1:5432` with local role `active_love` |
| Database driver | psycopg 3 (`psycopg[binary]`) |
| File storage | Private Supabase review bucket for uploaded files; public bucket only after safeguarding approval and deliberate publication |
| Tests | Django test runner, pytest, Vitest |
| Image handling | `Pillow` for studio logo/favicon uploads |
| Admin/CMS | Custom React studio at `/studio` with a dashboard, workspace sidebar, global search, read-only audit logs, record/page previews, live metrics and review queue, backed by Django auth/sessions and `/api/studio/` endpoints |

No new technologies were added; the studio uses the existing React/Vite, Django and Django REST Framework stack. Interface icons are a small local set of inline SVG components, so no icon package or external icon service was introduced. The dashboard colour reference uses CSS custom properties only.

Local PostgreSQL remains the source of truth for pages, Field Notes, activities, contributions, reports, forms, submissions, Team Members and editable UI strings. Team records are seeded from `backend/site_api/fixtures/team_seed.json`; imported team portraits remain inactive and unpublished until consent and safeguarding are re-confirmed. Organisation name, slogan and tagline come from SiteSettings, and public/studio labels come from `GET /api/ui-strings/`. Uploaded media begins in a private Supabase review bucket. Only reviewed assets deliberately published are copied to the public bucket; the database tracks the object path and eventual public URL.

## 1. Configure the environment

From the `backend` folder, copy `.env.example` to `.env`, then set real values for every required variable. Django fails fast with a clear message if a required variable is missing. The local `.env` is gitignored and credentials are never documented here.

```powershell
cd backend
Copy-Item .env.example .env
```

Required variables: `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` and `DB_PORT`. Supabase variables stay blank until a real project and bucket exist.

Create the database once, if it does not already exist:

```powershell
$secure = Read-Host "Postgres password" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -w -c 'CREATE DATABASE "254_revamp";'
```

On this local machine `postgres` is the permanent owner of the database and all of its tables, and Django connects as `postgres`. Set that in `backend/.env`:

```dotenv
DB_USER=postgres
DB_PASSWORD=<your-local-postgres-password>
```

Because the app user is also the owner, migrations, fixtures and the running site all work without extra grants.

If a previous repair left `254_revamp` owned by `active_love`, put ownership back on `postgres` once:

```powershell
cd backend
$secure = Read-Host "Postgres password" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -w -d postgres -c 'ALTER DATABASE "254_revamp" OWNER TO postgres;'
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -w -d 254_revamp -c 'ALTER SCHEMA public OWNER TO postgres;'
Remove-Item Env:\PGPASSWORD
```

For a production-style setup you can instead create a restricted login role and keep `postgres` as owner. `backend/scripts/fix_local_db_access.sql` grants that role read/write access without changing ownership:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -w -d postgres -f "scripts\fix_local_db_access.sql"
```

With that split, schema migrations must be run as `postgres` (the owner) and the site runs as the restricted role.

## 2. Install and run

```powershell
# From the project root
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# Build the frontend
cd frontend
npm install
npm run build
cd ..

# Run the backend from the backend folder
cd backend
..\.venv\Scripts\python.exe manage.py migrate
..\.venv\Scripts\python.exe manage.py loaddata initial_data
..\.venv\Scripts\python.exe manage.py createsuperuser
..\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

See `COMMANDS.md` for copy-ready commands.

Open <http://127.0.0.1:8000/> for the public site. The CMS is the React studio at <http://127.0.0.1:5173/studio> on the Vite dev server; `/admin/` is removed and returns 404.

For frontend development with hot reload:

```powershell
cd frontend
npm run dev
# http://127.0.0.1:5173/studio is the CMS; /api proxies to Django on port 8000
```

## Supporter experience

Public engagement does not require registration: visitors can browse, submit volunteer interest, make donation/support enquiries, contact the organisation and subscribe to updates. Optional supporter accounts are a later opt-in stage, separate from staff accounts. No live payment gateway or supporter login has been activated without verified organisation and provider details.

## Studio account

The studio uses Django auth/sessions. Create your local staff account with `manage.py createsuperuser`; credentials are not stored in this repository or documentation. You can change the password later from the studio's password-change screen.

## Tests

Run each suite from the directory shown in `COMMANDS.md`:

```powershell
# Backend folder — Django test runner
..\.venv\Scripts\python.exe manage.py test site_api -v 2

# Backend folder — pytest (django settings are in pytest.ini)
..\.venv\Scripts\python.exe -m pytest

# Frontend folder — Vitest
npm test

# Frontend folder — production build
npm run build
```

Automated checks cover published/safeguarded content filtering (including Team Members and Home Visits), consent validation, active-only UI string delivery, Field Note search and filters, honeypot spam protection, studio dashboard/manifest, studio CRUD and audit logs, per-resource search, global studio search, staff-only page preview, record previews, bulk actions, administrator overrides, session login/logout and password change, sitemap/robots, the safe Supabase-not-configured state and frontend helpers. Studio API tests replace the former Django Admin template tests.

## Content and safeguarding rules

- No invented dates, founders, board members, registration numbers, homes, donors, sponsors, statistics or payment details.
- Archive photographs and film remain in `private_archive/media_archive` and are not served by Django's public media directory. Every archive item must be individually reviewed for consent, child privacy and safeguarding before future use.
- Uploads are stored in the private Supabase review bucket and remain drafts. The uploader confirms permission to store and submit the file for review; this is not publication approval. Revoking approval, editing, unpublishing or deleting a managed published Media Asset removes its public storage copy before the database change is accepted.
- Images showing identifiable children's faces are not accepted in the public-media workflow. Public image fields and images embedded in page content must reference a published, safeguarding-approved Media Asset. Team portraits use approved Media Asset URLs rather than direct local uploads. Media storage fields cannot be edited through the record form.
- A safeguarding reviewer can approve an eligible asset. An authorised publisher can then publish it; only at that point is it copied from the private review bucket to the public bucket.
- Public records remain available only when both `status = published` and `safeguarding_approved = true`. New content is created as a draft; safeguarding approval and publication are separate steps. Content edits revoke approval and return live records to draft. Changes to page sections also return their parent page to draft for fresh review.
- The four existing Field Notes are published and safeguarding-approved; no publication dates were invented, so `published_at` remains empty.
- Studio actions create audit entries with the user, timestamp, action, resource, record and field changes. The read-only trail is available at `/studio/logs` and `GET /api/studio/logs/`.
- The published phone and WhatsApp details come from the organisation's previous website. Payment details remain placeholders until the organisation supplies verified information.
- Form submissions are stored locally, validated, rate-limited and protected with a honeypot field.

## Supabase Storage setup

Supabase is optional during local testing. To enable secure media review:

1. Create a Supabase project.
2. Create a **public** bucket named by `SUPABASE_STORAGE_BUCKET` (default example: `254-active-love`). This bucket is for assets that have passed safeguarding review and have been deliberately published.
3. Create a **private** bucket named by `SUPABASE_REVIEW_BUCKET` (default example: `254-active-love-review`). Do not make this bucket public.
4. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` and `SUPABASE_REVIEW_BUCKET` to `backend/.env`.
5. Restart Django. Studio uploads are placed in the private bucket and are available to authorised reviewers through short-lived signed preview URLs.
6. A media asset is copied to the public bucket only when safeguarding approval and publication have both been completed.

The service-role key is server-side only and must never be included in frontend code or shared project archives. Supabase public bucket downloads are accessible to anyone who has the URL; private buckets require authenticated access or time-limited signed URLs. Do not store unreviewed files in the public bucket. See `ARCHITECTURE.md` for the local-to-hosted path.

### Studio roles

After creating the first administrator account, create the standard Studio groups:

```powershell
cd backend
python manage.py setup_studio_roles
python manage.py set_studio_role --username editor_username --role "Content Editor"
python manage.py set_studio_role --username finance_username --role "Finance & Reporting"
python manage.py set_studio_role --username reviewer_username --role "Safeguarding Reviewer"
python manage.py set_studio_role --username viewer_username --role "Read-only Viewer"
```

Assign the appropriate role to each staff account. Once the standard groups exist, unassigned staff accounts are denied Studio access by default. Superusers and the Studio Administrator role retain full access. Review actual staff responsibilities before assigning roles.

## Local-first support model

The public website and its forms remain available without supporter registration. The agreed supporter model is hybrid: public donation, volunteer, partner and contact journeys remain open; optional donor/volunteer accounts may be introduced as a later stage after contribution verification, volunteer workflows, privacy and support capacity have been validated. Do not require an account to donate, volunteer or contact the organisation.

## Credential safety

The supplied original ZIP contained a `.env` file. Treat any credentials in that archive as exposed and rotate them before use. Keep the real `backend/.env` local and untracked; share only `.env.example`.

## Useful URLs

- Public site: `/`
- Field Notes: `/field-notes/`
- Homes we have visited: `/how-we-help#homes-we-have-visited`
- Visit detail page: `/homes-we-visit/<slug>/`
- Community Hub: `/community-hub/`
- Transparency Centre: `/transparency/`
- Contact: `/contact/`
- Privacy & Safeguarding: `/privacy/`
- Studio CMS: <http://127.0.0.1:5173/studio>
- Studio home visits: <http://127.0.0.1:5173/studio/visits>
- Studio upload: <http://127.0.0.1:5173/studio/upload>
- Studio audit logs: <http://127.0.0.1:5173/studio/logs>
- Studio APIs: `/api/studio/` (session login/logout, manifest, dashboard, audit logs, CRUD, bulk actions, administrator overrides, global search, page preview, upload and password change)
- Home Visits API: `/api/home-visits/` (published, safeguarding-approved and consent-confirmed records only)
- Team Members: `/api/team/` (published, safeguarding-approved, active records only)
- Page preview: `/studio/preview/our-story` (staff-only; shows unpublished changes)
- Django Admin: removed; `/admin/` returns 404
- API root examples: `/api/pages/home/`, `/api/field-notes/`
- Active theme: `/api/themes/active/`
- Active brand: `/api/brand/active/`
- SEO: `/sitemap.xml`, `/robots.txt`

No commit or push to GitHub has been made.
