# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Inventory and stock-ledger REST API: Django 6.1 + Django REST Framework, Python 3.13, managed with `uv`.

## Commands

```bash
uv sync
cp .env.example .env            # then set DJANGO_SECRET_KEY
export UV_ENV_FILE=.env         # `uv run` does not load .env without this
uv run python manage.py migrate
uv run python manage.py seed_demo        # idempotent; also creates the "Stock clerk" group
uv run python manage.py runserver        # docs at /api/docs/, admin at /admin/
```

Checks to run before calling a change done (there is no CI workflow):

```bash
uv run python manage.py test
uv run ruff check . && uv run ruff format --check .
uv run python manage.py makemigrations --check --dry-run
uv run python manage.py spectacular --validate --fail-on-warn --file /dev/null
```

Single app, class or test (Django test runner, not pytest):

```bash
uv run python manage.py test suppliers
uv run python manage.py test catalog.tests.test_services.RecordMovementTests
uv run python manage.py test catalog.tests.test_services.RecordMovementTests.test_adjustment_can_reduce_stock
```

Tests need `DJANGO_SECRET_KEY` and `DJANGO_DEBUG=true` (both come from `.env`). With debug off, `SECURE_SSL_REDIRECT` is on and most API tests fail.

## Software factory

When asked to send work to the factory, plan it in this session and write a request file with a `--- plan ---` section (format in `factory/README.md`) to `factory/inbox/`. Factory agents run on a small model, so make each task description explicit. Starting a live run uses the user's plan limits: ask first.

## Pull requests

Changes reach `main` through a pull request, never a direct push. Fill in `.github/pull_request_template.md`.

## Architecture

### Apps and dependency direction

| Package | Owns | May import |
|---|---|---|
| `catalog/` | categories, items, stock ledger | `suppliers`, `common` |
| `suppliers/` | suppliers | `common` |
| `common/` | code shared across apps (not a Django app, not in `INSTALLED_APPS`) | no app |

Dependencies point one way only. Code needed by both apps goes in `common/`.

Each app's `api/urls.py` only registers viewsets on a `SimpleRouter`. `config/api_urls.py` merges those into one `DefaultRouter` mounted at `/api/v1/`, so a new app must be added to the loop there.

### Request flow

```
request -> urls -> view (permissions, filters) -> serializer (shape and types)
                     |
                     +-> service (business rules, transaction) -> model -> database
errors  <- exception handler <- domain exceptions
```

CRUD goes straight from view to model. Only operations with real business rules get a service.

Domain errors in `catalog/exceptions.py` know nothing about HTTP. `catalog/api/exception_handler.py` maps `StockConflict` subclasses to 409, other `DomainError`s to 400, and `ProtectedError` to 409, as `{"code", "detail"}`.

### Stock is a ledger

`Item.stock` is a cached total of `StockMovement` rows. Change it only through `catalog.services.record_movement()`, which locks the rows, updates the item and appends the movement in one transaction. Movements are immutable: fix a mistake with a new entry. Used records are `PROTECT`ed; retire items and suppliers with `is_active=False`.

Rules are enforced twice on purpose: serializers or services give good error messages, and database constraints guarantee correctness.

SQLite ignores `select_for_update()`. Concurrency safety here comes from `transaction_mode: IMMEDIATE` in `config/settings.py`; on PostgreSQL, remove that option and the row locks take over. Tests do not exercise the locks.

### API conventions

- Login is required by default; viewsets opt into stricter rules (`common.permissions.IsStaffOrReadOnly`). Recording a movement needs the `catalog.add_stockmovement` permission.
- Global pagination and ordering come from `common/`. `StableOrderingFilter` appends `pk` so pages do not overlap.
- Declare `is_active` on serializers as `common.serializers.ActiveFlagField`. Plain DRF booleans turn a form-encoded create that omits the field into `False`. A form-encoded `PUT` that omits it still sets `False`.
- Keep list endpoints free of N+1 queries (`select_related` / `annotate`); tests assert query counts.
- API tests extend `common.testing.BaseAPITestCase`, which clears the cache because throttle counters live there.
