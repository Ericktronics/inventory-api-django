"""Test helpers shared across apps."""

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from rest_framework.test import APITestCase


def make_user(username="alice", *, staff=False, permissions=()):
    """`permissions` are written like in has_perm(): "app_label.codename"."""
    user = get_user_model().objects.create_user(
        username=username, password="test-pass-123", is_staff=staff
    )
    for permission in permissions:
        app_label, codename = permission.split(".")
        user.user_permissions.add(
            Permission.objects.get(content_type__app_label=app_label, codename=codename)
        )
    return user


class BaseAPITestCase(APITestCase):
    def setUp(self):
        cache.clear()  # throttle counters live in the cache

    def login(self, **kwargs):
        user = make_user(**kwargs)
        self.client.force_authenticate(user)  # skip the token dance in tests
        return user
