"""Small helpers so each test states only what matters to it."""

from decimal import Decimal

from catalog.models import Category, Item

CLERK_PERMISSIONS = ("catalog.add_stockmovement",)


def make_item(sku="SKU-1", **overrides):
    category, _ = Category.objects.get_or_create(name="General")
    fields = {"category": category, "name": "Widget", "price": Decimal("10.00"), **overrides}
    return Item.objects.create(sku=sku, **fields)
