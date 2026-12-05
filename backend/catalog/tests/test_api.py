"""The HTTP contract: status codes, permissions and response shapes."""

from django.urls import reverse
from rest_framework import status

from catalog.models import Item
from catalog.tests.factories import CLERK_PERMISSIONS, make_item
from common.testing import BaseAPITestCase, make_user


class AuthTests(BaseAPITestCase):
    def test_anonymous_requests_are_rejected(self):
        response = self.client.get(reverse("item-list"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_token_login(self):
        make_user()
        response = self.client.post(
            reverse("auth-token"), {"username": "alice", "password": "test-pass-123"}
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {response.data['token']}")
        self.assertEqual(self.client.get(reverse("item-list")).status_code, 200)

    def test_login_is_throttled(self):
        bad = {"username": "nobody", "password": "wrong"}
        codes = [self.client.post(reverse("auth-token"), bad).status_code for _ in range(6)]
        self.assertEqual(codes, [400] * 5 + [429])


class ItemTests(BaseAPITestCase):
    def test_staff_create_item_and_cannot_set_stock(self):
        self.login(staff=True)
        category = make_item().category
        response = self.client.post(
            reverse("item-list"),
            {"sku": "new-1", "name": "New", "category": category.pk, "price": "5.00", "stock": 99},
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual((response.data["sku"], response.data["stock"]), ("NEW-1", 0))

    def test_form_encoded_create_without_is_active_is_active(self):
        self.login(staff=True)
        category = make_item().category
        response = self.client.post(
            reverse("item-list"),
            {"sku": "form-1", "name": "Form", "category": category.pk, "price": "1.00"},
            format="multipart",
        )
        self.assertTrue(response.data["is_active"], response.data)

    def test_duplicate_sku_in_another_case_is_a_validation_error(self):
        self.login(staff=True)
        existing = make_item(sku="DUP")
        response = self.client.post(
            reverse("item-list"),
            {"sku": "dup", "name": "X", "category": existing.category.pk, "price": "1.00"},
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("sku", response.data)

    def test_negative_price_is_rejected(self):
        self.login(staff=True)
        item = make_item()
        response = self.client.patch(reverse("item-detail", args=[item.pk]), {"price": "-1"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_regular_user_cannot_modify_catalog(self):
        self.login()
        item = make_item()
        response = self.client.delete(reverse("item-detail", args=[item.pk]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_deleting_a_used_category_returns_409(self):
        self.login(staff=True)
        item = make_item()
        response = self.client.delete(reverse("category-detail", args=[item.category.pk]))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "protected")

    def test_list_filters_and_orders(self):
        self.login()
        make_item(sku="CHEAP", price=1)
        make_item(sku="MID", price=50)
        make_item(sku="DEAR", price=500)
        response = self.client.get(reverse("item-list"), {"min_price": 10, "ordering": "-price"})
        self.assertEqual([row["sku"] for row in response.data["results"]], ["DEAR", "MID"])

    def test_list_query_count_does_not_grow_with_rows(self):
        self.login()
        for n in range(10):
            make_item(sku=f"N-{n}")
        with self.assertNumQueries(2):  # COUNT for pagination + one SELECT with JOIN
            self.client.get(reverse("item-list"))

    def test_summary_and_low_stock(self):
        self.login()
        make_item(sku="A", price="2.50", reorder_level=1)
        b = make_item(sku="B", price="10.00", reorder_level=1)
        Item.objects.filter(pk=b.pk).update(stock=4)

        summary = self.client.get(reverse("item-summary")).data
        self.assertEqual(
            summary,
            {"item_count": 2, "total_units": 4, "stock_value": "40.00", "low_stock_count": 1},
        )
        low = self.client.get(reverse("item-low-stock")).data
        self.assertEqual([row["sku"] for row in low["results"]], ["A"])

    def test_summary_of_empty_inventory(self):
        self.login()
        self.assertEqual(self.client.get(reverse("item-summary")).data["stock_value"], "0.00")


class MovementTests(BaseAPITestCase):
    def setUp(self):
        super().setUp()
        self.item = make_item()
        self.url = reverse("item-movements", args=[self.item.pk])

    def test_clerk_records_movement(self):
        self.login(permissions=CLERK_PERMISSIONS)
        response = self.client.post(self.url, {"kind": "receive", "quantity": 8})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["balance_after"], 8)
        self.assertEqual(response.data["created_by"], "alice")

    def test_user_without_permission_is_forbidden(self):
        self.login()
        response = self.client.post(self.url, {"kind": "receive", "quantity": 8})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_insufficient_stock_returns_409(self):
        self.login(permissions=CLERK_PERMISSIONS)
        response = self.client.post(self.url, {"kind": "issue", "quantity": 1})
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "insufficient_stock")

    def test_invalid_movement_returns_400(self):
        self.login(permissions=CLERK_PERMISSIONS)
        response = self.client.post(self.url, {"kind": "adjust", "quantity": 1})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_error_bodies_match_the_readme(self):
        self.login(permissions=CLERK_PERMISSIONS)
        conflict = self.client.post(self.url, {"kind": "issue", "quantity": 1})
        self.assertEqual(
            conflict.json(),
            {"code": "insufficient_stock", "detail": "SKU-1 has 0 unit(s); cannot remove 1."},
        )
        invalid = self.client.post(self.url, {"kind": "adjust", "quantity": 1})
        self.assertEqual(
            invalid.json(),
            {"code": "invalid_movement", "detail": "An adjustment needs a note explaining why."},
        )

    def test_ledger_is_read_only_over_http(self):
        self.login(staff=True)
        response = self.client.post(reverse("stockmovement-list"), {})
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
