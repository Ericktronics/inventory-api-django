# Architecture

This document describes the components in this repository and how they fit together.
For the reasons behind the security choices see [security.md](security.md); for sign-in
details see [authentication.md](authentication.md).

## Components

```mermaid
flowchart LR
    Browser["React SPA<br/>frontend/"] -- "/api (Vite dev proxy)" --> API
    Bruno["Bruno collection<br/>bruno/collection/"] -- "HTTP" --> API
    E2E["Playwright tests<br/>e2e/"] -- "drives" --> Browser
    E2E -- "temp DB" --> API
    subgraph Backend["Django + DRF (backend/)"]
        API["/api/v1/ REST API"]
        Admin["/admin/"]
    end
    API --> DB[("SQLite<br/>or PostgreSQL")]
    Admin --> DB
    Bruno -. "generated from OpenAPI schema" .-> API
```

| Component | Location | Role |
|---|---|---|
| Django project | `backend/config/` | settings, root URLs, `/api/v1/` router |
| `catalog` app | `backend/catalog/` | categories, items, stock ledger |
| `suppliers` app | `backend/suppliers/` | suppliers |
| `common` package | `backend/common/` | shared base model, permissions, pagination, filters, test helpers (not a Django app) |
| React SPA | `frontend/` | staff and clerk UI, talks only to the REST API |
| Bruno collection | `bruno/` | API client collection, generated from the OpenAPI schema |
| End-to-end suite | `e2e/` | Playwright tests against a temporary database |
| Documentation | `docs/`, `README.md` | this folder and the project overview |

## App dependency rules

Dependencies point one way. A module may import only what its row in this table allows.

| Package | Owns | May import |
|---|---|---|
| `backend/catalog/` | categories, items, stock ledger | `suppliers`, `common` |
| `backend/suppliers/` | suppliers | `common` |
| `backend/common/` | shared code | no app |

Code needed by both apps goes in `backend/common/`. Each app's `api/urls.py` only registers viewsets
on a `SimpleRouter`; `backend/config/api_urls.py` merges them into one `DefaultRouter` mounted at
`/api/v1/`. A new app must be added to the loop in that file.

## Request flow

```mermaid
flowchart LR
    R["request"] --> U["urls"]
    U --> V["view<br/>(permissions, filters)"]
    V --> S["serializer<br/>(shape and types)"]
    V --> SV["service<br/>(business rules, transaction)"]
    SV --> M["model"]
    S --> M
    M --> DB[("database")]
    SV -. "domain errors" .-> EH["exception handler"]
    EH --> E["{code, detail} response"]
```

- **Views** check permissions and apply filters, search and ordering.
- **Serializers** check the shape and types of input and format output.
- **Services** hold business rules and the transaction. Only operations with real rules get a
  service. Plain CRUD goes straight from view to model.
- **Domain exceptions** (`backend/catalog/exceptions.py`) know nothing about HTTP.
  `backend/catalog/api/exception_handler.py` maps them: `StockConflict` subclasses become 409, other
  `DomainError`s become 400, `ProtectedError` becomes 409. All return `{"code", "detail"}`.

## Stock ledger

`Item.stock` is a cached total of `StockMovement` rows. It changes only through
`catalog.services.record_movement()`, which, in one transaction:

1. locks the item row with `select_for_update()`,
2. checks the rules (inactive items cannot receive, stock cannot go below zero, stock cannot
   exceed `MAX_STOCK`),
3. updates `Item.stock`,
4. appends an immutable `StockMovement` with the signed change and `balance_after`.

```mermaid
sequenceDiagram
    participant C as Client
    participant V as ItemViewSet.movements
    participant S as record_movement()
    participant DB as Database
    C->>V: POST /api/v1/items/{id}/movements/
    V->>V: check catalog.add_stockmovement
    V->>S: kind, quantity, supplier
    Note over S,DB: one transaction
    S->>DB: SELECT item FOR UPDATE
    S->>S: validate rules (raise DomainError on failure)
    S->>DB: UPDATE item.stock
    S->>DB: INSERT StockMovement
    S-->>V: movement
    V-->>C: 201 Created
```

Rules in this design:

- **Movements are immutable.** A mistake is fixed with a new entry, never an edit or delete.
- **Used records are protected.** `PROTECT` foreign keys stop deleting items or suppliers that
  have history (HTTP 409). Retire them with `is_active=False` instead.
- **Two layers of checks.** Serializers and services return readable errors; database
  constraints guarantee correctness even if application code is bypassed.
- **Concurrency.** `select_for_update()` is ignored by SQLite. Safety on SQLite comes from
  `transaction_mode: IMMEDIATE` in `backend/config/settings.py`. On PostgreSQL, remove that option and
  the row locks do the work. The test suite does not exercise the locks.

## API conventions

- Login is required by default (`IsAuthenticated`). Viewsets opt into stricter rules, such as
  `common.permissions.IsStaffOrReadOnly`. Recording a movement needs
  `catalog.add_stockmovement`.
- Pagination and ordering are global. `StableOrderingFilter` appends `pk` so pages do not
  overlap.
- Boolean `is_active` fields use `common.serializers.ActiveFlagField`, so a form-encoded
  request that omits the field does not silently set it to `False`.
- List endpoints avoid N+1 queries with `select_related` or `annotate`; tests assert query
  counts.

Endpoints are listed in the [README](../README.md). The live schema is
at `/api/docs/`.

## Frontend structure

```mermaid
flowchart TD
    main["main.tsx"] --> App["App.tsx<br/>routes"]
    App --> Login["pages/LoginPage"]
    App --> PR["auth/ProtectedRoute"]
    PR --> Layout["components/Layout"]
    Layout --> Pages["pages/<br/>Items, ItemDetail, ItemNew, ItemEdit,<br/>LowStock, Categories, Suppliers"]
    Pages --> Comp["components/<br/>ItemTable, ItemForm, MovementForm,<br/>StaffOnly, Pagination, ..."]
    Pages --> Hooks["hooks/useApi.ts"]
    Pages --> Res["api/resources.ts, api/inventory.ts"]
    Login --> AC["auth/AuthContext.tsx"]
    AC --> TS["auth/tokenStorage.ts<br/>(sessionStorage)"]
    Res --> Client["api/client.ts<br/>apiFetch()"]
    Hooks --> Client
    AC --> Client
    Client --> API["/api/v1/"]
```

| Path | Contents |
|---|---|
| `src/main.tsx`, `src/App.tsx` | entry point and route table |
| `src/auth/` | `AuthContext` (sign-in state), `ProtectedRoute`, `tokenStorage` (the only module that touches `sessionStorage`) |
| `src/api/` | `client.ts` (`apiFetch`, `ApiError`, the single 401 event), `resources.ts` and `inventory.ts` (endpoint helpers) |
| `src/hooks/` | `useApi.ts` data-loading hook |
| `src/pages/` | one component per route; most have a `*.test.tsx` next to them |
| `src/components/` | shared UI; `StaffOnly` mirrors backend permissions for display only |
| `src/styles/` | plain CSS: `tokens.css` (custom properties for colour, type, spacing), `base.css` (shell, tables, forms, buttons), `lists.css`, `item-pages.css` |
| `src/test/` | Vitest setup and fetch stubs |

The UI only hides controls that the backend would refuse anyway. The backend enforces every
rule. Text is rendered through React; no code uses `dangerouslySetInnerHTML`.

In development, Vite proxies `/api` to the Django server (`VITE_API_TARGET`, default
`http://127.0.0.1:8000`), so the browser sees one origin and the backend's CORS policy stays
closed.

## Bruno collection

`bruno/generate.ts` runs `manage.py spectacular` and writes `bruno/collection/` from the
OpenAPI schema. The generated files are never edited by hand. `npm run check` fails when the
committed collection differs from what the schema produces. See [bruno/README.md](../bruno/README.md).
