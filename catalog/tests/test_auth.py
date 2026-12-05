"""The auth helper endpoints: who am I, and logging out."""

from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token

from common.testing import BaseAPITestCase, make_user


class CurrentUserTests(BaseAPITestCase):
    def test_anonymous_gets_401(self):
        response = self.client.get(reverse("auth-me"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_staff_user_flags(self):
        self.login(username="boss", staff=True)
        response = self.client.get(reverse("auth-me"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            {"username": "boss", "is_staff": True, "can_record_movement": False},
        )

    def test_plain_user_flags(self):
        self.login(username="pat")
        response = self.client.get(reverse("auth-me"))
        self.assertEqual(
            response.data,
            {"username": "pat", "is_staff": False, "can_record_movement": False},
        )

    def test_user_with_permission_can_record_movement(self):
        self.login(username="clerk", permissions=["catalog.add_stockmovement"])
        response = self.client.get(reverse("auth-me"))
        self.assertEqual(
            response.data,
            {"username": "clerk", "is_staff": False, "can_record_movement": True},
        )


class LogoutTests(BaseAPITestCase):
    def test_anonymous_gets_401(self):
        response = self.client.post(reverse("auth-logout"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_rejects_the_same_token_afterwards(self):
        user = make_user()
        token = Token.objects.create(user=user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, status.HTTP_200_OK)

        response = self.client.post(reverse("auth-logout"))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Token.objects.filter(key=token.key).exists())

        self.assertEqual(
            self.client.get(reverse("auth-me")).status_code, status.HTTP_401_UNAUTHORIZED
        )

    def test_logout_without_token_still_returns_204(self):
        self.login()
        response = self.client.post(reverse("auth-logout"))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
