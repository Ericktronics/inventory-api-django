"""Translate non-HTTP errors into consistent HTTP responses."""

from django.db.models import ProtectedError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

from catalog.exceptions import DomainError, StockConflict


def _error(code: str, detail: str, http_status: int) -> Response:
    return Response({"code": code, "detail": detail}, status=http_status)


def api_exception_handler(exc, context):
    if isinstance(exc, StockConflict):
        return _error(exc.code, str(exc), status.HTTP_409_CONFLICT)
    if isinstance(exc, DomainError):
        return _error(exc.code, str(exc), status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, ProtectedError):
        return _error(
            "protected",
            "Cannot delete: other records depend on this one.",
            status.HTTP_409_CONFLICT,
        )
    # Everything else keeps DRF's behaviour; unknown errors still become a 500.
    return exception_handler(exc, context)
