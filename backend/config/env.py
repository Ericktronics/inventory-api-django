"""Tiny helpers for reading configuration from environment variables.

Keeping configuration in the environment (https://12factor.net/config) means the
same code runs in development and production, and secrets never enter git.
"""

import os

from django.core.exceptions import ImproperlyConfigured


def env_str(name: str, default: str | None = None) -> str:
    """Return a variable, failing loudly at startup if it is required but missing."""
    value = os.environ.get(name, default)
    if value is None:
        raise ImproperlyConfigured(f"Environment variable {name} is required.")
    return value


def env_bool(name: str, default: bool = False) -> bool:
    # bool("False") is True in Python, so the text has to be compared explicitly.
    return env_str(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    """Parse a comma-separated variable: "a.com, b.com" -> ["a.com", "b.com"]."""
    return [part.strip() for part in env_str(name, default).split(",") if part.strip()]
