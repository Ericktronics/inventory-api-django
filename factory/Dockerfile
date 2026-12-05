FROM node:24-bookworm-slim

ARG CLAUDE_CODE_VERSION=2.1.337
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates ripgrep \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION} \
  && useradd --create-home engineer \
  && mkdir -p /run/factory \
  && chown engineer /run/factory
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Browser for end-to-end tests. Its system libraries need root, so install them at build time.
ARG PLAYWRIGHT_VERSION=1.65.2
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/playwright
RUN npx -y playwright@${PLAYWRIGHT_VERSION} install --with-deps chromium \
  && chown -R engineer /opt/playwright

USER engineer
ENV FACTORY_DIR=/run/factory \
    FACTORY_WORK=/home/engineer/work \
    FACTORY_CONFIG=/opt/factory/config.json \
    UV_PROJECT_ENVIRONMENT=/home/engineer/venv \
    DJANGO_SECRET_KEY=factory-throwaway-key-not-a-secret-used-only-inside-containers \
    DJANGO_DEBUG=true

# Install Python and the project dependencies once, at build time.
# The build command passes the directory that holds the Python project.
ARG BACKEND_DIR=.
COPY --chown=engineer ${BACKEND_DIR}/pyproject.toml ${BACKEND_DIR}/uv.lock ${BACKEND_DIR}/.python-version \
  /home/engineer/deps/
RUN mkdir -p /home/engineer/work && cd /home/engineer/deps && uv sync --frozen

# Factory code is owned by root, so agents cannot rewrite their own gates or hooks.
USER root
COPY factory/package.json /opt/factory/package.json
COPY factory/config.json /opt/factory/config.json
COPY factory/lib /opt/factory/lib
COPY factory/agent /opt/factory/agent
COPY factory/test/fake-claude.ts /opt/factory/test/fake-claude.ts
RUN chmod +x /opt/factory/agent/bus.ts /opt/factory/agent/git-hooks/commit-msg \
    /opt/factory/test/fake-claude.ts \
  && ln -s /opt/factory/agent/bus.ts /usr/local/bin/bus
USER engineer
WORKDIR /home/engineer
CMD ["node", "/opt/factory/agent/runner.ts"]
