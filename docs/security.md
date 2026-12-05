# Security

This document covers the threats to the inventory system, the controls against them, the
known trade-offs, the audit results and the open risks. The backend is the authority for
every permission. The React app and the Bruno collection only mirror those rules.

## Scope

- Django REST API (`backend/catalog/`, `backend/suppliers/`, `backend/common/`, `backend/config/`)
- React app (`frontend/`)
- Bruno collection generator (`bruno/`)
- Playwright end-to-end suite (`e2e/`)

## Threats and controls

| Threat | Control | Where it is tested |
|---|---|---|
| Anonymous access to data | `IsAuthenticated` is the default permission. Viewsets opt into `IsStaffOrReadOnly`. | `backend/catalog/tests/test_api.py`, `backend/suppliers/tests/test_api.py` |
| A signed-in user changing catalog data | `IsStaffOrReadOnly` rejects writes from non-staff with 403. The UI hides write controls, but that is cosmetic. | `test_api.py` and `e2e/tests/viewer.spec.ts` (viewer gets 403 from the API) |
| Recording stock without the right | `CanRecordMovement` checks the Django model permission `catalog.add_stockmovement`. | `test_api.py`, `test_auth.py` (`can_record_movement` flag) |
| Password guessing | `LoginView` uses `ScopedRateThrottle` with the `login` scope (5/min). | `backend/catalog/tests/test_api.py::test_login_is_throttled` |
| Abuse by anonymous or signed-in clients | Anonymous 100/hour, signed-in 2000/hour (`DEFAULT_THROTTLE_RATES`). Unchanged by this review. | Settings only |
| Stock drift from concurrent writes | Stock changes go through `record_movement()`, which locks rows. SQLite uses `transaction_mode: IMMEDIATE`. | `backend/catalog/tests/test_services.py` (locks are not exercised) |
| Editing history | Movements are append-only: no update or delete routes exist. | Route shape in `backend/catalog/api/views.py` |
| Cross-site request forgery | The SPA sends a token header and `credentials: "omit"`, so no browser cookie rides along. | `frontend/src/api/client.test.ts` |
| Cross-origin reads | No CORS middleware is installed. The Vite dev server proxies `/api`, so the browser sees one origin. | `frontend/vite.config.ts` |
| Script injection (XSS) in the UI | React escapes all text. `dangerouslySetInnerHTML`, `innerHTML` and `eval` are not used anywhere (checked in this review). | Manual grep, see below |
| Token theft from storage | Token lives in `sessionStorage` (cleared when the tab closes, not shared between tabs). Logout deletes the server-side token. A 401 clears it. | `frontend/src/api/client.test.ts`, `frontend/src/auth/*` |
| Secrets in git | `backend/.env`, `backend/db.sqlite3` and `node_modules/` are ignored. E2E passwords are random per run. Bruno's environment has empty `password` and `token` values. | `git ls-files` check in this review |
| Clickjacking | `XFrameOptionsMiddleware` is enabled (Django default). | `backend/config/settings.py` |
| HTTP downgrade (production) | With `DEBUG` off: `SECURE_SSL_REDIRECT`, secure session and CSRF cookies, and HSTS. | `backend/config/settings.py` |
| Invalid input reaching the database | Serializers check types and ranges (price `>= 0`). The database has a `price >= 0` check constraint. The UI also rejects a negative price before sending. | `backend/catalog/tests/test_api.py`, `frontend/src/pages/ItemEditing.test.tsx` |
| Truncated lists hiding data | Categories and active suppliers are fetched on every page, not only the first 100. | `frontend/src/pages/ItemEditing.test.tsx` (categories across two pages) |

## Authentication design

- `POST /api/v1/auth/token/` exchanges a username and password for a DRF token. The
  token is created once per user (`Token.user` is a one-to-one field), so logging in again
  returns the same token.
- `GET /api/v1/auth/me/` reports who the token belongs to.
- `POST /api/v1/auth/logout/` deletes that token. Other sessions are not touched.
- Session authentication is also enabled for the browsable API. The SPA does not use it.

## The sessionStorage token trade-off

The React app keeps the API token in `sessionStorage`. The alternative is an `HttpOnly`
cookie, which JavaScript cannot read.

- **Why sessionStorage:** the API is token-based and cross-origin requests are not allowed.
  A cookie would need CSRF protection on every write and a cookie-setting login endpoint.
  `sessionStorage` keeps the SPA simple and stateless on the server.
- **The cost:** any script that runs on our origin can read the token. An XSS bug would
  leak the token, and the token does not expire, so the leak lasts until logout or until
  someone deletes the token.
- **Mitigations in place:** React escapes all rendered text. No code path builds HTML from
  strings, and no `dangerouslySetInnerHTML` is used. The token is sent only in the
  `Authorization` header, never in a URL. The token is cleared on 401, on logout and on a failed session restore.
- **Recommended hardening (not done):** a Content-Security-Policy that forbids inline
  scripts and `eval`. It would need to be served by the production web server, which is
  not part of this repository.

## Audit results

`npm audit` was run in `frontend/`, `e2e/` and `bruno/`.

| Directory | Before | Action | After |
|---|---|---|---|
| `frontend/` | 3 findings: 2 critical (`tinypool` prototype pollution to RCE), 1 moderate (`@vitest/mocker` path traversal and code injection) | `vitest` upgraded from `^3.2.0` to `^4.1.12`. It is a dev-only dependency; the app bundle does not change. | 0 |
| `e2e/` | 0 | none | 0 |
| `bruno/` | 0 | none | 0 |

No findings were accepted. `@playwright/test` stays pinned at `1.65.2`.

Note that `npm audit fix --force` would have moved vitest to 5.x. That is a major version
change, so the 4.x line was chosen instead.

## Code review results

- No secrets are tracked in git.
- No CORS policy is opened.
- Throttling and permission settings are unchanged.
- Read endpoints use `select_related` or `annotate`, and tests assert query counts.
- The logout endpoint was reviewed. Because the token is one per user, deleting the
  request's token is the same as deleting the user's tokens. No change was needed.

## Open risks

1. **Tokens never expire.** A leaked token works until the user logs out or a staff member
   deletes it. Consider expiry and rotation before wider use.
2. **One token per user, shared across devices.** Logging in on a second device returns the
   same token, and logging out on one device signs out all of them.
3. **XSS would expose the token** (see the trade-off above).
4. **No Content-Security-Policy or other security headers are set by Django.** These belong
   on the production web server.
5. **Login throttle is per IP.** Users behind one NAT share the 5/min limit. The anonymous
   limit of 100/hour can also block a shared address.
6. **Categories and suppliers are loaded page by page.** Each page is 100 rows. A very large
   catalogue makes the item form slow to open.
7. **SQLite is the default database.** Its locking is coarser than PostgreSQL's. Production
   should use PostgreSQL (see `CLAUDE.md`).
8. **The e2e suite runs in Chromium only**, and the tests do not cover throttling.
