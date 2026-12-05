# Bruno collection

`collection/` is the Bruno collection for the Inventory API. It is generated from the Django
OpenAPI schema by `generate.ts`.

**Never edit files in `collection/` by hand.** Change the API, then regenerate.

```bash
cd bruno
npm ci
npm run generate   # rewrites collection/ from the schema (needs the Python environment in `backend/`, and `backend/.env`)
npm run check      # exits 1 if collection/ differs from what the schema produces
npm test           # unit tests for the generator
```

Open the `collection/` folder in Bruno and pick the `local` environment. Set `username` and
`password` there (they are not stored in git). Run `auth/token_create` first: its post-response
script stores the token in the `token` secret variable that the other requests use.

The generator and its tests are TypeScript, run directly by Node 24. `npm run check` also type-checks
them with `tsc --noEmit`.
