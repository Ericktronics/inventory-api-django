# Inventory API

Inventory and stock-ledger system: a Django 6.1 + Django REST Framework API and a React
single-page app for the staff who work with stock. Categories hold items, every stock change
is an entry in an append-only ledger, and receipts can name the supplier the goods came from.

## Layout

| Directory | Contents |
|---|---|
| `backend/` | Django project. `catalog/` (categories, items, stock ledger), `suppliers/`, `common/` (shared code, not a Django app), `config/` (settings, URLs) |
| `frontend/` | React SPA (Vite, React Router, plain CSS). Talks only to `/api/v1/` |
| `e2e/` | Playwright browser tests on a temporary database, plus a screenshots script |
| `bruno/` | Bruno collection generated from the OpenAPI schema |
| `docs/` | Architecture, authentication, security and testing documents |

Backend dependencies point one way: `catalog` may import `suppliers` and `common`; `suppliers`
may import `common`; `common` imports no app.

## Quick start

Needs Python 3.13 and [uv](https://docs.astral.sh/uv/) for the backend, Node 24 for the rest.

### Backend

```bash
cd backend
uv sync
cp .env.example .env            # then set DJANGO_SECRET_KEY
export UV_ENV_FILE=.env         # makes `uv run` load .env
uv run python manage.py migrate
uv run python manage.py seed_demo          # demo data and the "Stock clerk" group; safe to repeat
uv run python manage.py createsuperuser    # seed_demo creates no login accounts
uv run python manage.py runserver
```

- API docs: http://127.0.0.1:8000/api/docs/
- Admin: http://127.0.0.1:8000/admin/

### Frontend

In a second terminal, with the backend running on port 8000:

```bash
cd frontend
npm ci                  # installs exactly what package-lock.json says
npm run dev             # http://127.0.0.1:5173, /api is proxied to the backend
```

Sign in with the superuser you created.

## Checks

Backend, from `backend/`:

```bash
uv run python manage.py test
uv run ruff check . && uv run ruff format --check .
uv run python manage.py makemigrations --check --dry-run
uv run python manage.py spectacular --validate --fail-on-warn --file /dev/null
```

Frontend, end-to-end and Bruno, from the repository root (each line runs in a subshell, so the lines can be pasted together):

```bash
(cd frontend && npm run lint && npm test && npm run build)
(cd bruno && npm run check && npm test)
(cd e2e && npx playwright install chromium && npm test)   # browser download is needed once
```

`.github/workflows/ci.yml` runs all of these on pull requests. Details, single-test commands
and how the end-to-end suite isolates its database are in [docs/testing.md](docs/testing.md).

## Using the API

Everything is under `/api/v1/` and needs a token unless noted.

```bash
BASE=http://127.0.0.1:8000/api/v1
curl -X POST $BASE/auth/token/ -d username=YOU -d password=YOURS
AUTH="Authorization: Token PASTE_TOKEN"

curl -H "$AUTH" "$BASE/items/?search=mouse&ordering=-price"
curl -H "$AUTH" $BASE/items/low-stock/
curl -H "$AUTH" -X POST $BASE/items/1/movements/ -d kind=receive -d quantity=5 -d supplier=1
curl -H "$AUTH" "$BASE/movements/?item=1"
```

| Method | Path | Who |
|---|---|---|
| POST | `auth/token/` | anyone (5 per minute per IP) |
| GET | `auth/me/` | signed in: username, `is_staff`, `can_record_movement` |
| POST | `auth/logout/` | signed in: deletes the caller's token (signs out every device using it) |
| GET | `categories/`, `items/`, `movements/`, `suppliers/` | signed in |
| POST, PUT, PATCH, DELETE | `categories/`, `items/`, `suppliers/` | staff |
| GET | `items/low-stock/`, `items/summary/` | signed in |
| POST | `items/{id}/movements/` | `catalog.add_stockmovement` permission |

Add a non-superuser to the **Stock clerk** group in the admin to let them record movements.
Tokens never expire.

## Design decisions

- **Stock is a ledger.** `Item.stock` changes only through `catalog.services.record_movement()`,
  which appends an immutable `StockMovement`. Fix a mistake with a new entry.
- **Concurrency.** A transaction plus row locks stop two requests selling the same unit. On
  SQLite, `transaction_mode: IMMEDIATE` provides the safety instead.
- **Deny by default.** Every endpoint requires login unless stated otherwise.
- **Rules are enforced twice.** Serializers and services give good messages; database
  constraints guarantee correctness.
- **History is kept.** Used records are protected (HTTP 409). Retire items and suppliers with
  `is_active=false`.

## Documentation

| Document | Covers |
|---|---|
| [docs/architecture.md](docs/architecture.md) | components, request flow, stock ledger, dependency rules, frontend structure |
| [docs/authentication.md](docs/authentication.md) | token and session auth, roles, throttling, known limits |
| [docs/testing.md](docs/testing.md) | running every test suite |
| [docs/security.md](docs/security.md) | threats, controls, open risks |
| [bruno/README.md](bruno/README.md) | generating and checking the Bruno collection |
| [CLAUDE.md](CLAUDE.md) | conventions for contributors and coding agents |

## Before production

- Use PostgreSQL and remove SQLite's `transaction_mode` option.
- Serve with gunicorn or uvicorn behind HTTPS and run `manage.py check --deploy`.
- Throttling uses per-process memory; use a shared cache such as Redis.
- Tokens never expire; consider expiring tokens or OAuth/JWT.
