from django.db import IntegrityError
from django.urls import reverse
from rest_framework import status

from common.testing import BaseAPITestCase
from suppliers.models import Supplier
from suppliers.tests.factories import make_supplier


class SupplierTests(BaseAPITestCase):
    def test_anonymous_requests_are_rejected(self):
        response = self.client.get(reverse("supplier-list"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_staff_can_create(self):
        self.login(staff=True)
        response = self.client.post(
            reverse("supplier-list"), {"name": "Acme", "email": "a@acme.example"}
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertTrue(response.data["is_active"])

    def test_form_encoded_create_without_is_active_is_active(self):
        self.login(staff=True)
        response = self.client.post(reverse("supplier-list"), {"name": "Acme"}, format="multipart")
        self.assertTrue(response.data["is_active"], response.data)

    def test_form_encoded_create_can_still_ask_for_inactive(self):
        self.login(staff=True)
        response = self.client.post(
            reverse("supplier-list"), {"name": "Acme", "is_active": "false"}, format="multipart"
        )
        self.assertFalse(response.data["is_active"], response.data)

    def test_regular_user_can_read_but_not_write(self):
        self.login()
        make_supplier()
        self.assertEqual(self.client.get(reverse("supplier-list")).data["count"], 1)
        response = self.client.post(reverse("supplier-list"), {"name": "Other"})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_name_is_unique_regardless_of_case(self):
        self.login(staff=True)
        make_supplier("Acme")
        response = self.client.post(reverse("supplier-list"), {"name": "ACME"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.data)

    def test_supplier_can_change_the_case_of_its_own_name(self):
        self.login(staff=True)
        supplier = make_supplier("acme")
        response = self.client.patch(
            reverse("supplier-detail", args=[supplier.pk]), {"name": "ACME"}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)

    def test_database_also_enforces_unique_name(self):
        make_supplier("Acme")
        with self.assertRaises(IntegrityError):
            Supplier.objects.create(name="acme")

    def test_api_root_lists_every_app(self):
        self.login()
        root = self.client.get(reverse("api-root")).data
        self.assertLessEqual({"items", "movements", "suppliers"}, set(root))
