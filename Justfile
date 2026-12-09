# Run the project in Docker. `just` lists the recipes.
# Needs Docker and just (macOS: brew install just).

tools := "docker compose run --rm --build tools bash -euc"
in_backend := "docker compose exec backend"
backend_deps := "(cd backend && uv sync --frozen)"

[private]
default:
    @just --list

# Build and start the API and web app, then wait until both answer
up:
    docker compose up -d --build --wait
    @echo "web      http://127.0.0.1:${WEB_PORT:-5173}"
    @echo "API docs http://127.0.0.1:${API_PORT:-8000}/api/docs/"
    @echo "sign in with an account from: just superuser"

# Stop the app (the database is kept)
down:
    docker compose down

# Follow the logs, optionally of one service: just logs backend
logs *service:
    docker compose logs -f {{ service }}

# Create a login account (asks for a password)
superuser:
    {{ in_backend }} python manage.py createsuperuser

# Add the demo data again (safe to repeat; `up` already does it)
seed:
    {{ in_backend }} python manage.py seed_demo

# Run a Django command: just manage showmigrations
manage *args:
    {{ in_backend }} python manage.py {{ args }}

# Open a shell in the running API container
shell:
    {{ in_backend }} bash

# DELETE the Docker database and cached packages of this stack
[confirm("This deletes the Docker database and cached packages. Continue? (y/N)")]
reset:
    docker compose --profile tools down --volumes

# Run every test suite and check that CI runs
check: test-backend test-frontend test-bruno test-e2e test-factory

# Backend tests, lint, migration and schema checks
test-backend:
    {{ tools }} 'cd backend && uv sync --frozen && uv run python manage.py test && uv run ruff check . && uv run ruff format --check . && uv run python manage.py makemigrations --check --dry-run && uv run python manage.py spectacular --validate --fail-on-warn --file /dev/null'

# Frontend lint, unit tests and build
test-frontend:
    {{ tools }} '{{ backend_deps }} && cd frontend && npm ci && npm run lint && npm test && npm run build'

# Bruno collection freshness and generator tests
test-bruno:
    {{ tools }} '{{ backend_deps }} && cd bruno && npm ci && npm run check && npm test'

# Browser tests on a temporary database
test-e2e:
    {{ tools }} '{{ backend_deps }} && (cd frontend && npm ci) && cd e2e && npm ci && npm test'

# Software factory formatting, types and unit tests
test-factory:
    {{ tools }} 'cd factory && npm ci && npm test'

# PNGs of every page in e2e/screenshots/
screenshots:
    {{ tools }} '{{ backend_deps }} && (cd frontend && npm ci) && cd e2e && npm ci && npm run screenshots'

# Regenerate the API types and the Bruno collection after an API change
generate:
    {{ tools }} '{{ backend_deps }} && (cd frontend && npm ci && npm run types:generate) && cd bruno && npm ci && npm run generate'

# Apply formatting everywhere
format:
    {{ tools }} '(cd backend && uv sync --frozen && uv run ruff format .) && for dir in frontend bruno e2e factory; do (cd $dir && npm ci && npm run format); done'

# Open the software factory's terminal UI (needs Node 24+; it checks the rest and says what is missing)
factory-start:
    node factory/factory.ts start

# Software factory, on the host (needs Node 24+, gh, factory/.env): just factory run request.txt
factory *args:
    node factory/factory.ts {{ args }}
