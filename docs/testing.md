# Testing and checks

Four suites live in this repository. Each has its own commands and its own dependencies.
Run them from the directory shown. Every command exits on its own; none starts a server in
the foreground, except `npm run dev` and `runserver`, which are for manual use only.

## With Docker

`just check` runs every suite below, and the software factory's checks, in one container image
(`docker/tools/Dockerfile`). It needs only Docker and `just`; no `.env`, Python or Node.
Run one suite with `just test-backend`, `just test-frontend`, `just test-bruno`,
`just test-e2e` or `just test-factory`. The container keeps its own `node_modules` and
virtualenv in Docker volumes, so it does not disturb the ones on your machine.

The rest of this document is for running the suites without Docker.

| Suite | Directory | Tests | Needs |
|---|---|---|---|
| Backend | `backend/` | Django test runner, 55 tests | Python 3.13, `uv`, `.env` |
| Frontend | `frontend/` | Vitest and Testing Library, 50 tests, plus ESLint and a build | Node 24 |
| End-to-end | `e2e/` | Playwright, 7 browser and API tests on a temporary database | Node 24, `uv`, Chromium |
| Bruno | `bruno/` | generator unit tests (`node --test`) and a collection freshness check | Node 24, `uv`, `.env` |

## Prerequisites

```bash
cd backend
uv sync                          # backend dependencies from uv.lock
cp .env.example .env             # then set DJANGO_SECRET_KEY (never commit .env)
export UV_ENV_FILE=.env          # makes `uv run` load .env
```

Tests need `DJANGO_SECRET_KEY` and `DJANGO_DEBUG=true`. Both come from `.env`. With debug off,
`SECURE_SSL_REDIRECT` is on and most API tests fail.

## Backend

Run from `backend/` (`cd backend`).

```bash
cd backend
uv run python manage.py test                                  # all 55 tests
uv run python manage.py test suppliers                        # one app
uv run python manage.py test catalog.tests.test_services.RecordMovementTests
uv run python manage.py test catalog.tests.test_services.RecordMovementTests.test_adjustment_can_reduce_stock

uv run ruff check . && uv run ruff format --check .           # lint and format
uv run python manage.py makemigrations --check --dry-run      # fails if a model change has no migration
uv run python manage.py spectacular --validate --fail-on-warn --file /dev/null   # OpenAPI schema is valid
```

- Tests use the Django test runner, not pytest.
- API tests extend `common.testing.BaseAPITestCase`, which clears the cache because throttle
  counters live there.
- Tests assert query counts on list endpoints, so an N+1 regression fails a test.
- The concurrency locks (`select_for_update`) are not exercised by the tests.

## Frontend

Run from `frontend/`.

```bash
npm ci                # install exactly what package-lock.json says
npm run lint          # prettier --check, eslint, type check (npm run format fixes formatting)
npm test              # vitest run: 50 tests in jsdom
npm run build         # vite build into dist/ (git-ignored)
npm run dev           # dev server with /api proxied to http://127.0.0.1:8000 (manual use)
```

- Unit tests sit next to the code they test (`*.test.ts`, `*.test.tsx`).
- `src/test/` holds the Vitest setup and the fetch and inventory stubs used by page tests.
- To point the dev proxy at another backend, set `VITE_API_TARGET`.

## End-to-end

Run from `e2e/`. The suite starts its own backend and frontend, so do not start them first.

```bash
npm ci
npx playwright install chromium   # one-time browser download
npm test                          # prettier check, tsc, playwright test
npm run screenshots               # manual: PNGs of every route at 1280px and 375px in e2e/screenshots/
```

How it works (see `e2e/support.ts`, `e2e/playwright.config.ts` and `e2e/start-backend.ts`):

- A temporary directory holds a fresh SQLite database. The suite never touches
  `db.sqlite3` or your `.env`.
- Passwords are random per run, from `E2E_PASSWORD`. The users (`e2e-admin`, `e2e-clerk`,
  `e2e-viewer`) are created on that database only.
- The backend runs on `127.0.0.1:8765` and the frontend dev server on `127.0.0.1:5273`.
  Playwright stops both when the run ends. `global-teardown.ts` removes the temporary
  directory.
- Tests run one at a time (`workers: 1`) in Chromium, headless.
- Failed tests keep a trace (`trace: retain-on-failure`). Open it with
  `npx playwright show-trace <file>`.

Suites:

| File | Checks |
|---|---|
| `tests/auth.spec.ts` | sign in through the form, sign out, wrong password is rejected |
| `tests/items.spec.ts` | browse and search items, record a movement and see stock change, over-issue is rejected |
| `tests/viewer.spec.ts` | a viewer sees no edit or record controls, and the API returns 403 for a movement |

## Bruno collection

Run from `bruno/`.

```bash
npm ci
npm run check     # exits 1 if collection/ differs from the schema (runs manage.py spectacular)
npm test          # node --test test/*.test.ts
npm run generate  # rewrites collection/ — only after an API change, then commit the result
```

- `check` needs the Python environment and `.env`, because it exports the schema with
  `uv run python manage.py spectacular`.
- Never edit `bruno/collection/` by hand.

## Before you open a pull request

Run every suite that your change touches. For a change that touches the API, run all four. Run these from the repository root; each line runs in a subshell, so the block can be pasted whole.

```bash
(cd backend && uv run python manage.py test)
(cd backend && uv run ruff check . && uv run ruff format --check .)
(cd backend && uv run python manage.py makemigrations --check --dry-run)
(cd backend && uv run python manage.py spectacular --validate --fail-on-warn --file /dev/null)
(cd frontend && npm run lint && npm test && npm run build)
(cd bruno && npm run check && npm test)
(cd e2e && npm test)
```

`.github/workflows/ci.yml` runs all of these on every pull request.

Each directory with a `package.json` commits its `package-lock.json`. Install with `npm ci`,
not `npm install`, so the lock file is not changed by accident.
