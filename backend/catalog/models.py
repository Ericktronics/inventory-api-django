"""Domain models: the shape of the data and the rules the database enforces.

Validation in serializers gives friendly error messages. Constraints here are the
last line of defence: they hold even for the shell, scripts and the admin.
"""

from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from common.models import TimestampedModel

# The one definition of "low stock", as a database condition. See also Item.is_low_stock.
# F() compares two columns inside the database, row by row.
LOW_STOCK = Q(stock__lte=F("reorder_level"))


def normalise_sku(sku: str) -> str:
    return sku.strip().upper()


class Category(TimestampedModel):
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class ItemQuerySet(models.QuerySet):
    """Named, chainable queries: Item.objects.active().low_stock()."""

    def active(self):
        return self.filter(is_active=True)

    def low_stock(self):
        return self.filter(LOW_STOCK)


class Item(TimestampedModel):
    # PROTECT: deleting a category must never silently delete its items.
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="items")
    sku = models.CharField("SKU", max_length=40, unique=True)
    name = models.CharField(max_length=150, db_index=True)
    description = models.TextField(blank=True)
    # Money is Decimal, never float (0.1 + 0.2 != 0.3 in floating point).
    price = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal("0"))]
    )
    # A cached total of the movement ledger. Only catalog.services may change it.
    stock = models.PositiveIntegerField(default=0, editable=False)
    reorder_level = models.PositiveIntegerField(default=0)
    # "Soft delete": retire an item while keeping its history.
    is_active = models.BooleanField(default=True)

    objects = ItemQuerySet.as_manager()

    class Meta:
        ordering = ["name", "pk"]
        constraints = [
            models.CheckConstraint(condition=Q(price__gte=0), name="item_price_not_negative"),
        ]

    def __str__(self):
        return f"{self.sku} - {self.name}"

    def save(self, *args, **kwargs):
        self.sku = normalise_sku(self.sku)
        super().save(*args, **kwargs)

    def clean(self):
        # Runs during form/admin validation, before the uniqueness check.
        self.sku = normalise_sku(self.sku)

    @property
    def is_low_stock(self) -> bool:
        return self.stock <= self.reorder_level


class StockMovement(models.Model):
    """One immutable ledger entry. Mistakes are fixed by adding a new entry."""

    class Kind(models.TextChoices):
        RECEIVE = "receive", "Receive"
        ISSUE = "issue", "Issue"
        ADJUST = "adjust", "Adjustment"

    item = models.ForeignKey(Item, on_delete=models.PROTECT, related_name="movements")
    kind = models.CharField(max_length=10, choices=Kind.choices)
    quantity_change = models.IntegerField()  # signed: +10 received, -3 issued
    balance_after = models.PositiveIntegerField()  # makes auditing easy
    note = models.CharField(max_length=255, blank=True)
    # Where received goods came from. Optional: an opening balance has no supplier.
    supplier = models.ForeignKey(
        "suppliers.Supplier",
        on_delete=models.PROTECT,
        related_name="movements",
        null=True,
        blank=True,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="stock_movements"
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["item", "-created_at"], name="movement_item_recent_idx")]
        constraints = [
            models.CheckConstraint(condition=~Q(quantity_change=0), name="movement_not_zero"),
            # "receive" is Kind.RECEIVE; a nested Meta class cannot see Kind.
            models.CheckConstraint(
                condition=Q(supplier__isnull=True) | Q(kind="receive"),
                name="movement_supplier_only_on_receive",
            ),
        ]

    def __str__(self):
        return f"{self.item.sku} {self.quantity_change:+d}"

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("Stock movements are immutable.")
        super().save(*args, **kwargs)
