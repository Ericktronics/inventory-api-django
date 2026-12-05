# Authentication and authorisation

Authentication answers *who is calling*. Authorisation answers *what they may do*. The backend
enforces both; the React app only hides controls that would fail anyway.

## Two ways to authenticate

| Method | Used by | How |
|---|---|---|
| **Token** (`rest_framework.authentication.TokenAuthentication`) | scripts, Bruno, the React app | `Authorization: Token <key>` header |
| **Session** (`SessionAuthentication`) | the browsable API and `/api/auth/` login pages | Django session cookie |

Token auth is the primary method. The React app does not use session cookies. Session auth
exists so the browsable API works.

Tokens come from `rest_framework.authtoken`. Each user has at most one token
(`Token.user` is a one-to-one field), so logging in again returns the same key.

## Endpoints

All paths are under `/api/v1/`.

### `POST auth/token/`: sign in

Send `username` and `password`, as form data or JSON.

```bash
BASE=http://127.0.0.1:8000/api/v1
curl -X POST $BASE/auth/token/ -d username=YOU -d password=YOURS
# {"token": "9944b09199c62bcf9418ad846dd0e4bbdfc6ee4b"}
```

| Result | Status |
|---|---|
| Valid credentials | 200 with `{"token": ...}` |
| Wrong credentials or missing fields | 400 |
| More than 5 attempts in a minute from one IP | 429 |

Anyone may call this endpoint. It has no permission check, and it is throttled (see below).

### `GET auth/me/`: who am I

Requires authentication. Anonymous callers get 401.

```bash
curl -H "Authorization: Token $TOKEN" $BASE/auth/me/
# {"username": "clerk", "is_staff": false, "can_record_movement": true}
```

The React app calls this on page load to decide which controls to show. The values are
informational; the API still checks each request.

### `POST auth/logout/`: sign out

Requires authentication. It deletes the caller's token and returns 204.

```bash
curl -X POST -H "Authorization: Token $TOKEN" $BASE/auth/logout/
```

Because a user has only one token, this signs out **every device** that holds that token. A
new `auth/token/` call issues a new key. The endpoint deletes the user's token even when the
caller signed in with a session. Django sessions are not ended and other sessions stay valid.
After logout, the old key returns 401. Anonymous calls get 401.

## Roles

| Role | How to get it | What it may do |
|---|---|---|
| **Anonymous** | no credentials | call `auth/token/` only. Everything else returns 401. |
| **Signed in** | valid token or session | read categories, items, movements, suppliers, `items/low-stock/`, `items/summary/`, `auth/me/`; call `auth/logout/` |
| **Staff** | `is_staff=True` | everything a signed-in user can, plus create, update and delete categories, items and suppliers |
| **Stock clerk** (`catalog.add_stockmovement`) | membership of the **Stock clerk** group (created by `seed_demo`), or the permission assigned directly | record stock movements (`POST items/{id}/movements/`) |

Notes:

- Recording a movement checks the Django permission `catalog.add_stockmovement`, not
  `is_staff`. A staff user without that permission gets 403 on that endpoint. Superusers have
  every permission.
- Anonymous users get 401 (authentication required). Signed-in users without the right role
  get 403.
- Permission classes: `common.permissions.IsStaffOrReadOnly` (reads for signed-in users,
  writes for staff) and `catalog.api.permissions.CanRecordMovement`.

## Throttling

| Scope | Rate | Applies to |
|---|---|---|
| `login` | 5 per minute | `auth/token/` only, keyed by client IP (`REMOTE_ADDR`) |
| `anon` | 100 per hour | other endpoints, anonymous callers |
| `user` | 2000 per hour | other endpoints, signed-in callers |

The login view sets its own throttle class, so the general `anon` and `user` limits do not
apply to it. Counters are stored in Django's cache. With the default cache (local memory), each
process counts separately, so a multi-process deployment needs a shared cache such as Redis.

## Token lifetime

**Tokens do not expire.** A key stays valid until the user logs out or the token row is
deleted. Nothing in this project revokes tokens when a password changes. Deactivating a user
(`is_active=False`) stops that user from authenticating with any token.

## How the React app stores the token

- `auth/token/` returns the key, and the app saves it in `sessionStorage`
  (`frontend/src/auth/tokenStorage.ts`). It is cleared on logout, on a 401 from any request,
  and when the session cannot be restored.
- The key is sent only in the `Authorization` header, never in a URL.
- `sessionStorage` is per tab and is lost when the tab closes.
- Trade-off: JavaScript on the page can read the key. See
  [security.md](security.md#the-sessionstorage-token-trade-off).

## Known limits

- **No expiry or rotation.** A leaked token works until someone logs out or deletes it.
- **Shared token per user.** Two devices with the same user share one key. Logging out on one
  signs out both.
- **No revocation list for sessions.** Logout only touches the token, not Django sessions.
- **Throttle state is per process** unless the cache is shared (see above).
- **Login throttle uses `REMOTE_ADDR`.** `NUM_PROXIES` is not set, so the proxy's address is
  used when the API sits behind a reverse proxy. All users behind that proxy then share one
  budget of 5 sign-in attempts per minute. Spoofing `X-Forwarded-For` does not bypass it.
- **No multi-factor authentication, password reset or account lockout** in this project.
- **Credentials over plain HTTP** are exposed. Serve the API only over HTTPS in production.

## Moving to OAuth 2.0 (not implemented)

This section describes what the change would involve. Nothing here is built.

1. **Choose an authorisation server.** Either an external identity provider or a Django package
   such as `django-oauth-toolkit` inside this project. Using a package adds a dependency and a
   set of database tables.
2. **Pick grant types.** The React app would use the authorisation code flow with PKCE, with no
   client secret in the browser. Scripts and Bruno would use the client credentials or a
   device flow.
3. **Issue short-lived access tokens and refresh tokens.** Access tokens would expire after
   minutes. Refresh tokens would rotate on use and be revocable.
4. **Map roles to scopes.** For example `inventory.read`, `inventory.write`,
   `inventory.movements`. The permission classes would check scopes, and the existing Django
   permission (`catalog.add_stockmovement`) could stay as a second check.
5. **Change the token storage in the SPA.** Access tokens would still live in memory or
   `sessionStorage`, and a refresh path would be needed. Keep the rule that the backend is the
   only enforcer.
6. **Keep the old endpoints during migration.** `auth/token/` and DRF tokens would keep working
   until the clients (SPA, Bruno, scripts) have moved. Then remove them.
7. **Update the OpenAPI schema and the Bruno collection.** The security scheme changes, so
   `npm run generate` in `bruno/` must be run and committed.
8. **Test the flows.** Add tests for expiry, refresh rotation, revoked refresh tokens, and
   scope denial.

Until then, the token design above is what the API implements.
