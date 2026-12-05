"""Business rules, tested directly: no HTTP involved, so they are fast and precise."""

from django.db import IntegrityError
from django.db.models import ProtectedError
from django.test import TestCase

from catalog.exceptions import InactiveItem, InsufficientStock, InvalidMovement
from catalog.models import Item, StockMovement
from catalog.services import record_movement
from catalog.tests.factories import make_item
from common.testing import make_user

Kind = StockMovement.Kind


class RecordMovementTests(TestCase):
    @classmethod
    def setUpTestData(cls):  # created once per class, rolled back between tests
        cls.user = make_user()

    def setUp(self):
        self.item = make_item()

    def record(self, kind, quantity, note=""):
        return record_movement(
            item_id=self.item.pk, kind=kind, quantity=quantity, user=self.user, note=note
        )

    def stock(self):
        self.item.refresh_from_db()
        return self.item.stock

    def test_receive_then_issue_updates_stock_and_ledger(self):
        self.record(Kind.RECEIVE, 10)
        movement = self.record(Kind.ISSUE, 3)

        self.assertEqual(self.stock(), 7)
        self.assertEqual((movement.quantity_change, movement.balance_after), (-3, 7))
        self.assertEqual(self.item.movements.count(), 2)

    def test_cannot_issue_more_than_available(self):
        self.record(Kind.RECEIVE, 2)

        with self.assertRaises(InsufficientStock):
            self.record(Kind.ISSUE, 3)

        # The failed attempt must leave no trace.
        self.assertEqual(self.stock(), 2)
        self.assertEqual(self.item.movements.count(), 1)

    def test_invalid_input_is_rejected(self):
        cases = [
            (Kind.RECEIVE, 0, ""),
            (Kind.RECEIVE, -1, ""),
            (Kind.ISSUE, -1, ""),
            (Kind.ADJUST, 5, "   "),  # adjustment without a reason
            ("teleport", 1, ""),
        ]
        for kind, quantity, note in cases:
            with self.subTest(kind=kind, quantity=quantity), self.assertRaises(InvalidMovement):
                self.record(kind, quantity, note)
        self.assertEqual(self.item.movements.count(), 0)

    def test_adjustment_can_reduce_stock(self):
        self.record(Kind.RECEIVE, 5)
        self.record(Kind.ADJUST, -2, "Damaged")
        self.assertEqual(self.stock(), 3)

    def test_inactive_item_cannot_receive_but_can_be_cleared(self):
        self.record(Kind.RECEIVE, 5)
        Item.objects.filter(pk=self.item.pk).update(is_active=False)

        with self.assertRaises(InactiveItem):
            self.record(Kind.RECEIVE, 1)
        self.record(Kind.ISSUE, 5)
        self.assertEqual(self.stock(), 0)

    def test_ledger_entries_are_immutable(self):
        movement = self.record(Kind.RECEIVE, 1)
        movement.note = "rewritten history"
        with self.assertRaises(ValueError):
            movement.save()

    def test_item_with_history_cannot_be_deleted(self):
        self.record(Kind.RECEIVE, 1)
        with self.assertRaises(ProtectedError):
            self.item.delete()


class ItemModelTests(TestCase):
    def test_sku_is_normalised_and_unique(self):
        self.assertEqual(make_item(sku="  abc-1 ").sku, "ABC-1")
        with self.assertRaises(IntegrityError):
            make_item(sku="ABC-1")

    def test_database_rejects_negative_price(self):
        with self.assertRaises(IntegrityError):
            make_item(price=-1)

    def test_low_stock_includes_the_reorder_level_itself(self):
        at_level = make_item(sku="A", reorder_level=0)
        Item.objects.filter(pk=make_item(sku="B").pk).update(stock=1)
        self.assertQuerySetEqual(Item.objects.low_stock(), [at_level])
