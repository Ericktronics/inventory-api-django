"""Authorisation: authentication says WHO you are, permissions say what you MAY do."""

from rest_framework.permissions import BasePermission


class CanRecordMovement(BasePermission):
    """Uses Django's built-in model permission, assignable per user or group."""

    message = "You do not have permission to record stock movements."

    def has_permission(self, request, view):
        # has_perm() is False for anonymous users and True for superusers.
        return request.user.has_perm("catalog.add_stockmovement")
