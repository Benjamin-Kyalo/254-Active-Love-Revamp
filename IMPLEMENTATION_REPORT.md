# 254 Active Love Revamp — Implementation Report

**Status:** Local implementation prepared; runtime verification still required  
**Scope:** Public website, custom Studio administration, API security, safeguarding and local project handoff  
**Deployment:** Not performed

## Implemented

### Public website and brand
- Refreshed the public visual system around evergreen, dark forest, warm gold, restrained coral and light neutral surfaces.
- Applied Barlow Condensed for display typography, Source Sans 3 for body copy and IBM Plex Mono for small technical labels, with local font fallbacks.
- Removed the hero halo/ring treatment, gradients and blurred-header treatment from the active design styles.
- Reworked the homepage hero into a brand-led editorial composition rather than a generic badge/headline/button stack.
- Reworked Field Notes presentation toward an editorial story list instead of a repeated card grid.
- Updated navigation and footer organisation around the agreed public journeys: Our Story, Our Work, Get Involved, Field Notes, Community, Our Impact, Support Us, Transparency and Contact.
- Kept existing CMS content and organisation claims as source material; no new impact statistics, testimonials or organisational history were invented.

### Administration Studio
- Refreshed the Studio palette and core surfaces to align with the new brand direction.
- Added role-aware navigation and role-aware create/edit/delete/bulk controls in the interface.
- Displayed the active staff role in the Studio shell.
- Tightened the role model on the Django API so access is enforced server-side, not only by hiding buttons.
- Kept the administration product custom-built in React and Django rather than switching to Django Admin.

### Security, privacy and safeguarding
- Restricted public Site Settings output to an allow-list of public keys.
- Removed donor names and private notes from public contribution responses.
- Added separate review and publication steps for public content. New public content must start as a draft.
- Rejected requests that combine content edits, safeguarding approval and publication in a single operation.
- Automatically revoked safeguarding approval after content changes; published content returns to draft for review.
- Page-section creation, edits and deletion now return the parent page to draft and clear its approval.
- Added regression tests for the separate review/publish process and page re-review behaviour.
- Rejected images flagged as containing identifiable children's faces from the public-media upload workflow.
- Required a permission-to-store confirmation before private media submission; the confirmation is explicitly not publication approval.
- Moved the review workflow to a private Supabase bucket with short-lived signed previews. Approved assets are copied to the public bucket only after a separate publish action.
- Managed public media files are removed when approval is revoked, a published asset is edited/unpublished, or the record is deleted. Bulk demotion is disabled for Media Assets so the storage cleanup cannot be bypassed.
- Added image URL allow-list validation for public image fields and images embedded in CMS page content.
- Converted Team Member photos to approved Media Asset URLs rather than direct local image paths.
- Moved the historical media archive outside Django's public media directory. Historical team portraits and imported archive media are inactive/unpublished pending individual consent and safeguarding review.

### Architecture and project documentation
- Retained the existing React/Vite + Django REST Framework + PostgreSQL architecture after reviewing the project structure; no architectural replacement was justified by the available source.
- Kept the agreed local ports: Vite 5173, Django 8000 and PostgreSQL 5432.
- Kept Docker out of the setup.
- Added/updated migrations for unverified imported media and Team Member image references.
- Updated README, architecture and command documentation for the new review workflow, private storage, roles and local setup.

## Deliberately not activated

- **Online payments:** No payment provider or verified donation channel was supplied. Existing contribution and donation-enquiry routes remain available, but no live payment integration or invented account details were added.
- **Optional supporter accounts:** The approved public-first supporter journey is retained. Registered supporter accounts are a later, optional stage; registration is not required for public enquiries, volunteer interest or contribution enquiries.
- **Live email/SMS notifications:** No verified provider credentials or recipient arrangements were supplied.
- **Supabase production storage:** Code and configuration placeholders are prepared, but no real project URL, service-role key or buckets were supplied or configured. Uploads return a clear unavailable response until configured.
- **Publishing archive photographs/team portraits:** These remain private until the organisation confirms consent and safeguarding suitability for each item.
- **Hosting/deployment:** Not performed. The project remains a local development handoff as requested.

## Validation performed

- Python `compileall` completed successfully after the backend changes.
- All JSON fixture files parsed successfully.
- Confirmed the required AppDeploy UI-skill CSS header is present in both public and Studio stylesheet files.
- Confirmed the local project contains no `.env` file; only `.env.example` is included.
- Confirmed migrations 0001–0011 are present.

## Validation blocked by missing dependencies

The environment did not have Django or the frontend dependencies installed. Attempts to run the test/build commands therefore could not proceed:

- `python -m pytest site_api/tests.py -q`: blocked because Django is not installed.
- `npm run build`: blocked because Vite is not installed.
- `npm test`: blocked because Vitest is not installed.
- Installing dependencies was previously attempted but package downloads could not complete because the environment could not reach package registries.

The project has **not** been represented as runtime-tested. Run the documented Django tests, Vitest suite and Vite production build on a machine with the dependencies and PostgreSQL installed before deployment.

## Security notice about the supplied archive

The original ZIP contained a populated backend `.env` file. The working copy and handoff ZIP exclude that file. Treat credentials in the original uploaded archive as exposed and rotate the database password and any other real secrets contained in it. Copy `backend/.env.example` to `backend/.env` locally and enter fresh credentials. Never commit or share `.env` or a Supabase service-role key.

## Local setup checklist

1. Install Python 3.13, Node.js 22 and PostgreSQL 18 (or the compatible versions documented in the project).
2. Create database `254_revamp` and the local database role described in `README.md`.
3. Create `backend/.env` from `backend/.env.example` and add fresh local database credentials.
4. Install backend packages from `backend/requirements.txt`.
5. Install frontend packages with `npm ci` in `frontend/`.
6. Run migrations and load `initial_data` as documented in `README.md` and `COMMANDS.md`.
7. Run `python manage.py setup_studio_roles`, create a superuser and assign any additional team accounts to roles based on actual responsibilities.
8. Run Django tests, Vitest and the Vite production build.
9. Configure Supabase buckets only when ready to test the private review workflow with a real project.
10. Confirm donation channels, staff recipients, organisational copy, media consent and safeguarding approvals before production use.

## Important project paths

- Public frontend: `frontend/src/`
- Studio frontend: `frontend/src/studio/`
- Backend APIs and Studio permissions: `backend/api/`
- Database models, fixtures and migrations: `backend/site_api/`
- Private historical media archive: `private_archive/media_archive/`
- Local setup: `README.md` and `COMMANDS.md`
- Architecture details: `ARCHITECTURE.md`
