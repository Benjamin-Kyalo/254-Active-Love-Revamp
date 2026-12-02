# Command paths

All commands are PowerShell commands. Use the **working directory** shown in each section.

## Folder structure

```text
254 Active Love Revamp/
├── backend/
│   ├── api/            Public API endpoints, serializers and storage
│   ├── config/         Django settings and URL routing
│   ├── site_api/       Database models, studio APIs and tests
│   ├── media/          Uploaded and generated assets
│   ├── scripts/        Repeatable build/branding scripts
│   ├── manage.py
│   ├── pytest.ini
│   └── requirements.txt
├── frontend/
│   ├── src/            React pages, components and studio UI
│   ├── public/         Static public files
│   ├── dist/           Production build output
│   └── package.json
├── .venv/              Created locally during setup (not included in the handoff archive)
├── README.md
├── ARCHITECTURE.md
└── COMMANDS.md
```

Django Admin templates and admin CSS are removed; `/admin/` returns 404. The CMS is the React studio at `/studio`, backed by Django auth/sessions and `/api/studio/` endpoints. It includes global search, a read-only audit log at `/studio/logs`, staff-only page preview, record previews, visible inline icons, structured Team Members and editable UI strings. Team records are seeded from `backend/site_api/fixtures/team_seed.json`; interface copy is seeded from `backend/site_api/fixtures/ui_strings.json` and editable in the studio. The dashboard uses the supplied design-reference colours, scoped to `.studio-dashboard`. No new technologies or dependencies were added.

## Project locations

All paths are relative to the project root.

| Item | Path |
| --- | --- |
| Backend folder | `backend/` |
| Frontend folder | `frontend/` |
| API folder | `backend/api/` |
| Django project | `backend/config/` |
| Django app / studio APIs | `backend/site_api/` (`/api/studio/`) |
| Studio UI source | `frontend/src/` |
| Brand assets | `backend/media/brand/` |
| Brand script | `backend/scripts/prepare_brand_assets.py` |
| pytest config | `backend/pytest.ini` |
| Python interpreter | `.venv/Scripts/python.exe` |

## Backend — run from the `backend` folder

Working directory:

```powershell
cd backend
```

The Python environment remains in the project root, so backend commands use `..\.venv\Scripts\python.exe`.

```powershell
# Check Django configuration
..\.venv\Scripts\python.exe manage.py check

# Run the Django test suite (studio API tests replace Django Admin template tests)
..\.venv\Scripts\python.exe manage.py test site_api -v 1

# Run the pytest suite
..\.venv\Scripts\python.exe -m pytest

# Apply database migrations
..\.venv\Scripts\python.exe manage.py migrate

# Load the CMS fixture
..\.venv\Scripts\python.exe manage.py loaddata initial_data

# Start the local server (serves the API and built frontend, including the /studio route)
..\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000 --noreload

# Regenerate transparent logo variants and the favicon
..\.venv\Scripts\python.exe scripts\prepare_brand_assets.py
```

Use `manage.py runserver` without `--noreload` if you want automatic restarts while editing backend files.

### One-time database access repair

On this machine `postgres` owns the database and Django connects as `postgres`, so no extra grants are needed. If a repair attempt left `254_revamp` owned by `active_love`, restore ownership once:

```powershell
$secure = Read-Host "Postgres password" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -w -d postgres -c 'ALTER DATABASE "254_revamp" OWNER TO postgres;'
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -w -d 254_revamp -c 'ALTER SCHEMA public OWNER TO postgres;'
Remove-Item Env:\PGPASSWORD
```

If you prefer to run the site as the restricted `active_love` role while `postgres` stays the owner, grant access once instead. Migrations must then be run as `postgres`:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -w -d postgres -f "scripts\fix_local_db_access.sql"

$env:DB_USER = "postgres"
$env:DB_PASSWORD = $env:PGPASSWORD
..\.venv\Scripts\python.exe manage.py migrate
Remove-Item Env:\DB_USER, Env:\DB_PASSWORD, Env:\PGPASSWORD
```

If Django tests report that `test_254_revamp` already exists, add `--noinput` to the test command.

## Frontend — run from the `frontend` folder

Working directory:

```powershell
cd frontend
```

```powershell
# Install JavaScript dependencies
npm install

# Build production assets into frontend\dist
npm run build

# Run the Vitest suite
npm test

# Start the Vite development server on port 5173 with /api proxied to Django
npm run dev -- --host 127.0.0.1 --port 5173
# Open the studio at http://127.0.0.1:5173/studio
```

## URLs

| Purpose | URL |
| --- | --- |
| Public site | `http://127.0.0.1:8000/` |
| Studio CMS (Vite dev server) | `http://127.0.0.1:5173/studio` |
| Studio upload | `http://127.0.0.1:5173/studio/upload` |
| Studio audit logs | `http://127.0.0.1:5173/studio/logs` |
| Studio APIs | `http://127.0.0.1:8000/api/studio/` (session login/logout, manifest, dashboard, audit logs, CRUD, bulk actions, global search, page preview, upload and password change) |
| Team API | `http://127.0.0.1:8000/api/team/` (public, approved/active records only) |
| Page preview | `http://127.0.0.1:5173/studio/preview/our-story` (staff-only) |
| Django Admin | removed; `/admin/` returns 404 |
| Active theme API | `http://127.0.0.1:8000/api/themes/active/` |
| Active brand API | `http://127.0.0.1:8000/api/brand/active/` |
| Vite development site | `http://127.0.0.1:5173/` |

Studio sign-in uses Django auth/sessions with the staff account you create locally; credentials are intentionally not documented. The active theme, brand assets, site URL, team records and UI strings are managed in the studio and applied to both the website and studio. Public website routes are unchanged; Team Members are available at `/api/team/` only when published, safeguarding-approved and active. Supabase values in `backend/.env` remain blank until real credentials and both storage buckets are supplied. Pending uploads require a private review bucket; only reviewed and deliberately published assets are copied to the public bucket.

## Health checks

```powershell
# Confirm PostgreSQL is listening on 127.0.0.1:5432
Get-NetTCPConnection -LocalPort 5432 -State Listen -ErrorAction SilentlyContinue

# Confirm Django can query the database as the application role
..\.venv\Scripts\python.exe -c "import os,django; os.environ.setdefault('DJANGO_SETTINGS_MODULE','config.settings'); django.setup(); from django.db import connection; c=connection.cursor(); c.execute('SELECT current_database(), current_user'); print(c.fetchone())"

# Confirm the Vite development server is listening on 5173
Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue

# Confirm the studio route is served by the Vite development server
Invoke-WebRequest -Uri "http://127.0.0.1:5173/studio" -UseBasicParsing | Select-Object StatusCode
```

## Stopping the local server

If port 8000 is already in use, stop the process listening on it:

```powershell
Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
```
