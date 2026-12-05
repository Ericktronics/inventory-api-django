"""Load demo data: python manage.py seed_demo

Safe to run repeatedly (idempotent).
"""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand
from django.db import transaction

from catalog.models import Category, Item, StockMovement
from catalog.services import record_movement
from suppliers.models import Supplier

# category, sku, name, price, opening stock, reorder level
DEMO_ITEMS = [
    ("Electronics", "EL-KB-01", "Mechanical keyboard", "79.90", 25, 5),
    ("Electronics", "EL-MS-01", "Wireless mouse", "24.50", 4, 10),
    ("Electronics", "EL-MN-27", "27-inch monitor", "219.00", 8, 3),
    ("Stationery", "ST-NB-A5", "A5 notebook", "3.20", 200, 50),
    ("Stationery", "ST-PN-BL", "Blue pens (box of 12)", "5.75", 0, 20),
]


class Command(BaseCommand):
    help = "Create demo categories, items, opening stock, a supplier and the 'Stock clerk' group."

    @transaction.atomic
    def handle(self, *args, **options):
        clerks, _ = Group.objects.get_or_create(name="Stock clerk")
        clerks.permissions.add(
            Permission.objects.get(codename="add_stockmovement", content_type__app_label="catalog")
        )

        # A system account to own the opening entries. It has no usable password.
        seeder, created = get_user_model().objects.get_or_create(username="seed-bot")
        if created:
            seeder.set_unusable_password()
            seeder.save()

        Supplier.objects.get_or_create(
            name__iexact="Acme Wholesale",
            defaults={"name": "Acme Wholesale", "email": "orders@acme.example"},
        )

        added = 0
        for category_name, sku, name, price, opening, reorder in DEMO_ITEMS:
            category, _ = Category.objects.get_or_create(name=category_name)
            item, created = Item.objects.get_or_create(
                sku=sku,
                defaults={
                    "category": category,
                    "name": name,
                    "price": Decimal(price),
                    "reorder_level": reorder,
                },
            )
            if created and opening:
                record_movement(
                    item_id=item.pk,
                    kind=StockMovement.Kind.RECEIVE,
                    quantity=opening,
                    user=seeder,
                    note="Opening balance",
                )
            added += created

        self.stdout.write(self.style.SUCCESS(f"Demo data ready ({added} new item(s))."))
