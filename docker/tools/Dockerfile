# One image for every check: Node 24, uv, Python 3.13 and Chromium. Several suites
# need more than one of them (frontend, Bruno and e2e all call Django through uv).
# The Playwright tag must match @playwright/test in e2e/package.json.
FROM mcr.microsoft.com/playwright:v1.65.2-noble
COPY --from=ghcr.io/astral-sh/uv:0.11.25 /uv /usr/local/bin/uv

ENV UV_PYTHON_INSTALL_DIR=/opt/python \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    UV_LINK_MODE=copy \
    PYTHONDONTWRITEBYTECODE=1
RUN uv python install 3.13 \
  && apt-get update \
  && apt-get install -y --no-install-recommends git \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /repo
