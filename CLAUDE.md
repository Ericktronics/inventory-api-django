# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Inventory and stock-ledger REST API: Django 6.1 + Django REST Framework, Python 3.13, managed with `uv`.

## Commands

With Docker (`compose.yaml`, `Justfile`; needs only Docker and `just`):

```bash
just up              # API on :8000, web on :5173; migrates and seeds
just superuser       # interactive: create a login account
just check           # every suite CI runs; or test-backend, test-frontend, test-bruno, test-e2e, test-factory
just generate        # after an API change: frontend API types and Bruno collection
just down            # stop; `just reset` also deletes the Docker database
```

Keep the `Justfile` check recipes in step with `.github/workflows/ci.yml`. The Playwright image tag in `docker/tools/Dockerfile` must match `@playwright/test` in `e2e/package.json`.

Without Docker:

```bash
cd backend
uv sync
cp .env.example .env            # then set DJANGO_SECRET_KEY
export UV_ENV_FILE=.env         # `uv run` does not load .env without this
uv run python manage.py migrate
uv run python manage.py seed_demo        # idempotent; also creates the "Stock clerk" group
uv run python manage.py runserver        # docs at /api/docs/, admin at /admin/
```

Checks to run before calling a change done (`.github/workflows/ci.yml` runs the same checks; backend commands run in `backend/`):

```bash
cd backend
uv run python manage.py test
uv run ruff check . && uv run ruff format --check .
uv run python manage.py makemigrations --check --dry-run
uv run python manage.py spectacular --validate --fail-on-warn --file /dev/null
```

Single app, class or test (Django test runner, not pytest):

```bash
cd backend
uv run python manage.py test suppliers
uv run python manage.py test catalog.tests.test_services.RecordMovementTests
uv run python manage.py test catalog.tests.test_services.RecordMovementTests.test_adjustment_can_reduce_stock
```

Tests need `DJANGO_SECRET_KEY` and `DJANGO_DEBUG=true` (both come from `.env`). With debug off, `SECURE_SSL_REDIRECT` is on and most API tests fail.

Other suites (Node 24; run `npm ci` first, never `npm install`). Details in `docs/testing.md`. Run these from the repository root; each line is wrapped in parentheses so it runs in a subshell and the lines can be pasted together:

```bash
(cd frontend && npm run lint && npm test && npm run build)   # React app: ESLint, Vitest, Vite build
(cd frontend && npm run dev)                                 # manual only: dev server, proxies /api to :8000
(cd e2e && npm run screenshots)                              # manual: PNGs of every route at 1280px and 375px in e2e/screenshots/
(cd e2e && npm test)                                         # Playwright; starts its own backend (:8765) and frontend (:5273) on a temp DB
(cd bruno && npm run check && npm test)                      # collection matches the OpenAPI schema; generator tests
(cd bruno && npm run generate)                               # regenerate collection/ after an API change (never hand-edit)
```

The e2e suite needs Chromium once: `cd e2e && npx playwright install chromium`.

## Reading files

- Search with `grep` first, then read only the matching section using `offset` and `limit`.
- Do not re-read a file already in context unless it changed.
- Do not read lockfiles (`uv.lock`, `package-lock.json`) or `bruno/collection/` in full.
- For broad exploration, use a subagent and return only the findings.

## Software factory

The factory itself is TypeScript too: `cd factory && npm ci && npm test` checks it.

When asked to send work to the factory, use the `add-task` skill (`/add-task <description>`): plan it in this session and write a request file with a `--- plan ---` section (format in `factory/README.md`) to `factory/inbox/`. Factory agents run on a small model, so make each task description explicit. Starting a live run uses the user's plan limits: ask first.

## Pull requests

Changes reach `main` through a pull request, never a direct push. Fill in `.github/pull_request_template.md`.

## Architecture

### Apps and dependency direction

| Package | Owns | May import |
|---|---|---|
| `backend/catalog/` | categories, items, stock ledger | `suppliers`, `common` |
| `backend/suppliers/` | suppliers | `common` |
| `backend/common/` | code shared across apps (not a Django app, not in `INSTALLED_APPS`) | no app |

Dependencies point one way only. Code needed by both apps goes in `backend/common/`.

Each app's `api/urls.py` only registers viewsets on a `SimpleRouter`. `backend/config/api_urls.py` merges those into one `DefaultRouter` mounted at `/api/v1/`, so a new app must be added to the loop there.

### Request flow

```
request -> urls -> view (permissions, filters) -> serializer (shape and types)
                     |
                     +-> service (business rules, transaction) -> model -> database
errors  <- exception handler <- domain exceptions
```

CRUD goes straight from view to model. Only operations with real business rules get a service.

Domain errors in `backend/catalog/exceptions.py` know nothing about HTTP. `backend/catalog/api/exception_handler.py` maps `StockConflict` subclasses to 409, other `DomainError`s to 400, and `ProtectedError` to 409, as `{"code", "detail"}`.

### Stock is a ledger

`Item.stock` is a cached total of `StockMovement` rows. Change it only through `catalog.services.record_movement()`, which locks the rows, updates the item and appends the movement in one transaction. Movements are immutable: fix a mistake with a new entry. Used records are `PROTECT`ed; retire items and suppliers with `is_active=False`.

Rules are enforced twice on purpose: serializers or services give good error messages, and database constraints guarantee correctness.

SQLite ignores `select_for_update()`. Concurrency safety here comes from `transaction_mode: IMMEDIATE` in `backend/config/settings.py`; on PostgreSQL, remove that option and the row locks take over. Tests do not exercise the locks.

### API conventions

- Login is required by default; viewsets opt into stricter rules (`common.permissions.IsStaffOrReadOnly`). Recording a movement needs the `catalog.add_stockmovement` permission.
- Global pagination and ordering come from `backend/common/`. `StableOrderingFilter` appends `pk` so pages do not overlap.
- Declare `is_active` on serializers as `common.serializers.ActiveFlagField`. Plain DRF booleans turn a form-encoded create that omits the field into `False`. A form-encoded `PUT` that omits it still sets `False`.
- Keep list endpoints free of N+1 queries (`select_related` / `annotate`); tests assert query counts.
- API tests extend `common.testing.BaseAPITestCase`, which clears the cache because throttle counters live there.

### Frontend, end-to-end and Bruno

- `frontend/` is a React SPA (Vite, React Router). It talks only to `/api/v1/` and keeps the token in `sessionStorage` (`src/auth/tokenStorage.ts`, the only module that touches it). The UI mirrors backend permissions for display; the backend enforces them. Never use `dangerouslySetInnerHTML`.
- `e2e/` is Playwright. It runs the backend and frontend on a temporary SQLite database that is removed afterwards. It never reads `.env` or `db.sqlite3`.
- `bruno/collection/` is generated from the Django OpenAPI schema by `bruno/generate.ts`. Change the API, then run `npm run generate`; `npm run check` fails when the committed files are stale.
- TypeScript only in these three directories (no `.js`, `.jsx` or `.mjs` files; `strict` on; no `any`, `@ts-ignore` or `@ts-expect-error`). ES modules, Node 24 runs `.ts` files directly in `bruno/` and `e2e/`, so relative imports there use the `.ts` extension. `npm run lint` in `frontend/` also checks Prettier formatting (`npm run format` fixes it; `bruno/` and `e2e/` have the same) and type-checks. Each directory with a `package.json` commits its `package-lock.json` and has a `.gitignore` for `node_modules` and build output.
- Auth endpoints: `auth/token/` (login, throttled 5/min per IP), `auth/me/`, `auth/logout/` (deletes the caller's token). Tokens do not expire. See `docs/authentication.md`.
- Styling is Tailwind plus shadcn/ui components in `frontend/src/components/ui`, with theme variables in `frontend/src/index.css`. No plain CSS. Only shadcn/ui is allowed as a UI kit; no other UI kit or icon library.
- Architecture, request flow and frontend structure: `docs/architecture.md`.
