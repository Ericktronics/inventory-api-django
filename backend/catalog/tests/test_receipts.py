"""Receiving stock from a supplier: the rule, the HTTP contract and the query count."""

from io import StringIO

from django.core.management import call_command
from django.db import IntegrityError
from django.urls import reverse
from rest_framework import status

from catalog.exceptions import InactiveSupplier, InvalidMovement
from catalog.models import StockMovement
from catalog.services import record_movement
from catalog.tests.factories import CLERK_PERMISSIONS, make_item
from common.testing import BaseAPITestCase
from suppliers.models import Supplier
from suppliers.tests.factories import make_supplier

Kind = StockMovement.Kind


class SupplierReceiptTests(BaseAPITestCase):
    def setUp(self):
        super().setUp()
        self.user = self.login(permissions=CLERK_PERMISSIONS, staff=True)
        self.item = make_item()
        self.supplier = make_supplier()
        self.url = reverse("item-movements", args=[self.item.pk])

    def record(self, kind=Kind.RECEIVE, quantity=1, **kwargs):
        return record_movement(
            item_id=self.item.pk, kind=kind, quantity=quantity, user=self.user, **kwargs
        )

    def receive_over_http(self, supplier_id):
        return self.client.post(
            self.url, {"kind": "receive", "quantity": 4, "supplier": supplier_id}
        )

    def test_receipt_records_the_supplier(self):
        response = self.receive_over_http(self.supplier.pk)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(
            (response.data["supplier"], response.data["supplier_name"]),
            (self.supplier.pk, "Acme"),
        )

    def test_supplier_is_optional(self):
        response = self.client.post(self.url, {"kind": "receive", "quantity": 4})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertIsNone(response.data["supplier"])
        self.assertIsNone(response.data["supplier_name"])

    def test_unknown_supplier_is_a_validation_error(self):
        response = self.receive_over_http(999)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("supplier", response.data)

    def test_inactive_supplier_returns_409_and_changes_nothing(self):
        self.supplier.is_active = False
        self.supplier.save()
        response = self.receive_over_http(self.supplier.pk)
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], InactiveSupplier.code)
        self.assertFalse(self.item.movements.exists())

    def test_supplier_deactivated_after_it_was_loaded_is_rejected(self):
        Supplier.objects.filter(pk=self.supplier.pk).update(is_active=False)  # object is stale
        with self.assertRaises(InactiveSupplier):
            self.record(supplier=self.supplier)

    def test_seed_demo_reuses_a_supplier_named_in_another_case(self):
        make_supplier("ACME WHOLESALE")
        call_command("seed_demo", verbosity=0, stdout=StringIO())
        self.assertEqual(Supplier.objects.filter(name__iexact="acme wholesale").count(), 1)

    def test_only_a_receipt_can_name_a_supplier(self):
        self.record(quantity=5)
        for kind, quantity in [(Kind.ISSUE, 1), (Kind.ADJUST, -1)]:
            with self.subTest(kind=kind), self.assertRaises(InvalidMovement):
                self.record(kind, quantity, note="x", supplier=self.supplier)
        self.assertEqual(self.item.movements.count(), 1)

    def test_database_also_rejects_a_supplier_on_an_issue(self):
        with self.assertRaises(IntegrityError):
            StockMovement.objects.create(
                item=self.item,
                kind=Kind.ISSUE,
                quantity_change=-1,
                balance_after=0,
                supplier=self.supplier,
                created_by=self.user,
            )

    def test_supplier_with_receipts_cannot_be_deleted(self):
        self.record(supplier=self.supplier)
        response = self.client.delete(reverse("supplier-detail", args=[self.supplier.pk]))
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data["code"], "protected")

    def test_ledger_filters_by_supplier_without_extra_queries(self):
        for n in range(5):
            self.record(supplier=make_supplier(f"S{n}"))
        self.record(supplier=self.supplier)
        with self.assertNumQueries(2):  # COUNT for pagination + one SELECT with JOINs
            self.client.get(reverse("stockmovement-list"))
        response = self.client.get(reverse("stockmovement-list"), {"supplier": self.supplier.pk})
        self.assertEqual(response.data["count"], 1)
