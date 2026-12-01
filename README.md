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
| **Assets** | `backend/media/` | Locally stored approved archive media, logo variants and favicon; gitignored |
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
| Deep green | `#213F36` |
| Mid green | `#4A6B55` |
| Sage | `#859E6A` |
| Gold | `#C1A058` |
| Warm white | `#FCFCFC` |
| Warm and green tints | `#F7F0E2`, `#E8EFE4` |

The palette is defined by the active **254 Active Love Green** theme, with matching defaults in `frontend/src/styles.css` used by both the website and studio. The favicon and browser theme colour use the same values.

## Typography

| Role | Font | Weights |
| --- | --- | --- |
| Headings, hero and statements | Fraunces | 500, 600, 700 |
| Body, navigation and buttons | DM Sans | 400, 500, 600, 700 |
| Kickers, categories, dates and captions | IBM Plex Mono | 400, 500 |

Fonts load from Google Fonts via the import at the top of `frontend/src/styles.css`. The font stack is defined as `--font-heading`, `--font-body` and `--font-label`; local fallbacks are provided if the network is unavailable.

## Visual themes and brand

- **Studio → Visual themes**: add or edit colour palettes. Only one theme is active at a time; use **Activate selected** to switch the whole site.
- The active theme is served at `/api/themes/active/` and applied to the CSS variables on page load, so the website, studio, buttons, cards and Field Notes stay in sync.
- The active palette is **254 Active Love Green** (deep green, sage, gold and warm white). **254 Active Love**, **Green in Action** and **Warm Earth** remain available as alternatives.
- The studio uses one **Overview** dashboard at `/studio`; the sidebar is the single navigation. The studio header links to the website URL managed in **Site settings → Website URL**.
- The dashboard uses a dedicated accent palette taken from the supplied design reference: plum `#291720`, magenta `#820263`, teal `#42B695`, orange `#D28645`, pink `#D80669` and soft panel `#F5F5F5`. The public website keeps the green/gold brand palette; the reference colours are scoped to `.studio-dashboard`.
- Navigation, filters, badges, states and section labels now show small inline SVG icons on the public site and in the studio, with no icon package or CDN.
- Active theme, brand assets and the site URL are managed in the studio and applied to both the website and studio.
- Django Admin is removed; `/admin/` returns 404. Use the studio at <http://127.0.0.1:5173/studio> instead.
- **Studio → Brand assets**: replace the logo, upload a separate favicon, edit the alt text and choose whether the wordmark appears beside the logo.
- The attached organisation logo is active now. It was cleaned from its original black square into transparent marks: `backend/media/brand/logo.png` (brand-ink text for light surfaces and the studio), `backend/media/brand/logo-footer.png` (white text for the dark footer) and `backend/media/brand/favicon.png` (rounded brand tile). The untouched uploads are kept as `logo-original-black.png` and `favicon-original-black.png`.
- Re-run `..\.venv\Scripts\python.exe scripts\prepare_brand_assets.py` from the `backend` folder to regenerate those files.
- The active brand is served at `/api/brand/active/` and updates the header, footer and browser icon in both the website and studio.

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
| File storage | Local `backend/media/` folder; Supabase Storage remains an optional later adoption |
| Tests | Django test runner, pytest, Vitest |
| Image handling | `Pillow` for studio logo/favicon uploads |
| Admin/CMS | Custom React studio at `/studio` with a dashboard, workspace sidebar, global search, read-only audit logs, record/page previews, live metrics and review queue, backed by Django auth/sessions and `/api/studio/` endpoints |

No new technologies were added; the studio uses the existing React/Vite, Django and Django REST Framework stack. Interface icons are a small local set of inline SVG components, so no icon package or external icon service was introduced. The dashboard colour reference uses CSS custom properties only.

Local PostgreSQL remains the source of truth for pages, Field Notes, activities, contributions, reports, forms, submissions, Team Members and editable UI strings. Team records are seeded from `backend/site_api/fixtures/team_seed.json`; no hard-coded team HTML remains. Organisation name, slogan and tagline come from SiteSettings, and public/studio labels come from `GET /api/ui-strings/`. Supabase is used only for approved public files; its object paths and public URLs are recorded in the local database.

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

On a fresh machine, create the application role with your own password and grant access:

```sql
CREATE ROLE active_love LOGIN PASSWORD 'replace-with-your-local-password';
GRANT CONNECT ON DATABASE "254_revamp" TO active_love;
GRANT CREATE, USAGE ON SCHEMA public TO active_love;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO active_love;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO active_love;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON TABLES TO active_love;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL PRIVILEGES ON SEQUENCES TO active_love;
```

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

Automated checks cover published/safeguarded content filtering (including Team Members), active-only UI string delivery, Field Note search and filters, consent validation, honeypot spam protection, studio dashboard/manifest, studio CRUD and audit logs, per-resource search, global studio search, staff-only page preview, record previews, bulk actions, session login/logout and password change, sitemap/robots, the safe Supabase-not-configured state and frontend helpers. Studio API tests replace the former Django Admin template tests.

## Content and safeguarding rules

- No invented dates, founders, board members, registration numbers, homes, donors, sponsors, statistics or payment details.
- Archive photographs and film are published with the organisation's approval and required permissions. Child faces may appear only where that permission has been confirmed.
- Uploads require an explicit administrator confirmation that the file is approved and that permissions have been verified; the form records whether children's faces are visible.
- Records stay hidden from the public API until both `status = published` and `safeguarding_approved = true`.
- The four existing Field Notes are published and safeguarding-approved; no publication dates were invented, so `published_at` remains empty.
- Studio actions create audit entries with the user, timestamp, action, resource, record and field changes. The read-only trail is available at `/studio/logs` and `GET /api/studio/logs/`.
- The published phone and WhatsApp details come from the organisation's previous website. Payment details remain placeholders until the organisation supplies verified information.
- Form submissions are stored locally, validated, rate-limited and protected with a honeypot field.

## Supabase Storage setup

Supabase is optional during local testing. To enable it:

1. Create a Supabase project and a public bucket named in `SUPABASE_STORAGE_BUCKET`.
2. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to `backend/.env`. These remain placeholders until real credentials are supplied.
3. Restart Django.
4. In the studio, open **Upload** at `/studio/upload`.

The service role key is used server-side only and is never included in frontend code. See `ARCHITECTURE.md` for the migration path from local-only testing to hosted Supabase.

## Useful URLs

- Public site: `/`
- Field Notes: `/field-notes/`
- Community Hub: `/community-hub/`
- Transparency Centre: `/transparency/`
- Contact: `/contact/`
- Privacy & Safeguarding: `/privacy/`
- Studio CMS: <http://127.0.0.1:5173/studio>
- Studio upload: <http://127.0.0.1:5173/studio/upload>
- Studio audit logs: <http://127.0.0.1:5173/studio/logs>
- Studio APIs: `/api/studio/` (session login/logout, manifest, dashboard, audit logs, CRUD, bulk actions, global search, page preview, upload and password change)
- Team Members: `/api/team/` (published, safeguarding-approved, active records only)
- Page preview: `/studio/preview/our-story` (staff-only; shows unpublished changes)
- Django Admin: removed; `/admin/` returns 404
- API root examples: `/api/pages/home/`, `/api/field-notes/`
- Active theme: `/api/themes/active/`
- Active brand: `/api/brand/active/`
- SEO: `/sitemap.xml`, `/robots.txt`

No commit or push to GitHub has been made.
