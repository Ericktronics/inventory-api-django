# Inventory API

A small but realistic REST API built with Django and DRF. Categories hold items,
every stock change is recorded in an append-only ledger, and receipts can name
the supplier the goods came from.

## Quick start

```bash
cd backend
uv sync
cp .env.example .env            # then set DJANGO_SECRET_KEY
export UV_ENV_FILE=.env         # makes `uv run` load .env
uv run python manage.py migrate
uv run python manage.py seed_demo
uv run python manage.py createsuperuser
uv run python manage.py runserver
```

- Interactive API docs: http://127.0.0.1:8000/api/docs/
- Admin: http://127.0.0.1:8000/admin/

> **Existing checkouts:** the Django project moved into `backend/`. Move your local `.env` and
> `db.sqlite3` there (`mv .env db.sqlite3 backend/`) and run all `uv` commands from `backend/`.

### Frontend (React)

Needs Node 24 and the backend running on port 8000. Open a second terminal:

```bash
cd frontend
npm ci                  # installs exactly what package-lock.json says
npm run dev             # http://127.0.0.1:5173, /api is proxied to the backend
```

Sign in with a user you created with `createsuperuser` (`seed_demo` creates no login
accounts). Other suites and commands are in [docs/testing.md](docs/testing.md).

### Bruno collection

`bruno/collection/` is a generated Bruno collection. Open that folder in Bruno, choose the
`local` environment, set `username` and `password` there, and run `auth/token_create` first.
See [bruno/README.md](bruno/README.md).

## Try it

```bash
BASE=http://127.0.0.1:8000/api/v1
curl -X POST $BASE/auth/token/ -d username=YOU -d password=YOURS
AUTH="Authorization: Token PASTE_TOKEN"

curl -H "$AUTH" "$BASE/items/?search=mouse&ordering=-price"
curl -H "$AUTH" $BASE/items/low-stock/
curl -H "$AUTH" $BASE/items/summary/
curl -H "$AUTH" -X POST $BASE/items/1/movements/ -d kind=issue -d quantity=2
curl -H "$AUTH" "$BASE/movements/?item=1"
curl -H "$AUTH" -X POST $BASE/suppliers/ -d name="Globex"          # staff only
curl -H "$AUTH" -X POST $BASE/items/1/movements/ -d kind=receive -d quantity=5 -d supplier=1
curl -H "$AUTH" "$BASE/movements/?supplier=1"
```

## Endpoints (under `/api/v1/`)

| Method | Path | Who |
|---|---|---|
| POST | `auth/token/` | anyone (5 per minute per IP) |
| GET | `auth/me/` | signed in: username, `is_staff`, `can_record_movement` |
| POST | `auth/logout/` | signed in: deletes the caller's token (signs out every device using it) |
| GET | `categories/`, `items/`, `movements/`, `suppliers/` | signed in |
| POST, PUT, PATCH, DELETE | `categories/`, `items/`, `suppliers/` | staff |
| GET | `items/low-stock/`, `items/summary/` | signed in |
| POST | `items/{id}/movements/` | `catalog.add_stockmovement` permission |

Give a non-superuser that permission by adding them to the **Stock clerk** group
(created by `seed_demo`) in the admin.

Tokens never expire. Details on sign-in, roles and throttling are in
[docs/authentication.md](docs/authentication.md).

## Documentation

| Document | Covers |
|---|---|
| [docs/architecture.md](docs/architecture.md) | components, request flow, stock ledger, dependency rules, frontend structure (Mermaid diagrams) |
| [docs/authentication.md](docs/authentication.md) | token and session auth, roles, throttling, token lifetime, known limits, OAuth 2.0 option |
| [docs/testing.md](docs/testing.md) | how to run backend, frontend, end-to-end and Bruno checks |
| [docs/security.md](docs/security.md) | threats, controls, audit results, open risks |
| [bruno/README.md](bruno/README.md) | generating and checking the Bruno collection |

## Apps

| App | Owns | May import |
|---|---|---|
| `backend/catalog/` | categories, items, stock ledger | `suppliers`, `common` |
| `backend/suppliers/` | suppliers | `common` |
| `backend/common/` | shared base model, permission, serializer field, filter, pagination, test helpers (not a Django app) | no app |

Dependencies point one way, so apps never import each other in a circle.
`backend/config/api_urls.py` joins each app's router into `/api/v1/`.

## Architecture

```
request -> urls -> view (permissions, filters) -> serializer (shape and types)
                     |                                  
                     +-> service (business rules, transaction) -> model -> database
errors  <- exception handler <- domain exceptions
```

Simple reads and catalog CRUD go straight from view to model. Only operations
with real business rules get a service; adding layers everywhere is not a virtue.

## Reading order

| # | File | What to learn |
|---|---|---|
| 1 | `backend/catalog/models.py`, `backend/common/models.py` | abstract models, constraints, indexes, custom QuerySets |
| 2 | `backend/catalog/services.py` | transactions, row locking, keyword-only arguments |
| 3 | `backend/catalog/exceptions.py` | domain errors that are independent of HTTP |
| 4 | `backend/catalog/api/serializers.py` | input vs output serializers, validation order |
| 5 | `backend/catalog/api/views.py` | viewsets, custom actions, N+1, aggregation |
| 6 | `backend/catalog/api/permissions.py`, `backend/common/permissions.py` | authentication vs authorisation |
| 7 | `backend/catalog/api/filters.py`, `backend/common/filters.py` | filtering, search, stable pagination |
| 8 | `backend/catalog/api/exception_handler.py` | consistent error responses |
| 9 | `backend/config/settings.py`, `backend/config/env.py` | secure defaults, environment config |
| 10 | `backend/catalog/tests/` | testing rules, contract and query counts |
| 11 | `backend/suppliers/`, `backend/common/` | a second app, dependency direction, shared code |

## Key design decisions

1. **Stock is a ledger.** `Item.stock` cannot be edited; it changes only with a
   `StockMovement`, so you can always answer "why is this number what it is?"
2. **Concurrency is handled.** `transaction.atomic` plus a lock stops two
   requests from selling the same unit.
3. **Deny by default.** Every endpoint requires login unless stated otherwise.
4. **Defence in depth.** Serializers give good messages; database constraints
   guarantee correctness.
5. **History is never destroyed.** Used records are protected (HTTP 409); retire
   items with `is_active=false`.

## Development

Backend checks (run from `backend/`):

```bash
cd backend
uv run python manage.py test
uv run ruff check . && uv run ruff format --check .
uv run python manage.py makemigrations --check --dry-run
uv run python manage.py spectacular --validate --fail-on-warn --file /dev/null
```

Frontend, end-to-end and Bruno checks are listed in [docs/testing.md](docs/testing.md).

## Not production-ready yet

- Use PostgreSQL (and drop SQLite's `transaction_mode` option).
- Serve with gunicorn or uvicorn behind HTTPS; run `check --deploy`.
- Throttling uses per-process memory; use a shared cache such as Redis.
- Tokens never expire; consider expiring tokens or OAuth/JWT.

## Exercises

1. Add a `transfer` operation between two warehouses (one transaction, two entries;
   think about lock ordering to avoid deadlocks).
2. Add an `Idempotency-Key` header so a retried request is not applied twice.
3. Write a CI workflow that runs the four development commands above.
