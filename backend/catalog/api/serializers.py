"""Serializers translate between JSON and Python objects, and validate input."""

from decimal import Decimal

from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from catalog.models import Category, Item, StockMovement
from catalog.services import MAX_QUANTITY
from common.serializers import ActiveFlagField
from suppliers.models import Supplier


class UpperCaseCharField(serializers.CharField):
    """Normalise BEFORE validators run.

    Upper-casing in validate_sku() would be too late: the uniqueness check would
    already have compared "abc" with "ABC" and found no clash.
    """

    def to_internal_value(self, data):
        return super().to_internal_value(data).upper()


class CategorySerializer(serializers.ModelSerializer):
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        # List fields explicitly; "__all__" leaks new columns automatically.
        fields = ["id", "name", "description", "item_count", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]

    def get_item_count(self, category) -> int:
        # Annotated by the viewset queryset; a just-created category has none.
        return getattr(category, "item_count", 0)


class ItemSerializer(serializers.ModelSerializer):
    sku = UpperCaseCharField(
        max_length=40, validators=[UniqueValidator(queryset=Item.objects.all())]
    )
    price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal("0"))
    category_name = serializers.CharField(source="category.name", read_only=True)
    is_low_stock = serializers.BooleanField(read_only=True)
    is_active = ActiveFlagField(required=False)

    class Meta:
        model = Item
        fields = [
            "id",
            "sku",
            "name",
            "description",
            "category",
            "category_name",
            "price",
            "stock",
            "reorder_level",
            "is_low_stock",
            "is_active",
            "created_at",
            "updated_at",
        ]
        # stock changes only through movements, so clients cannot write it.
        read_only_fields = ["stock", "created_at", "updated_at"]


class StockMovementSerializer(serializers.ModelSerializer):
    """Output shape of a ledger entry."""

    sku = serializers.CharField(source="item.sku", read_only=True)
    created_by = serializers.CharField(source="created_by.get_username", read_only=True)
    supplier_name = serializers.CharField(source="supplier.name", read_only=True, allow_null=True)

    class Meta:
        model = StockMovement
        fields = [
            "id",
            "item",
            "sku",
            "kind",
            "quantity_change",
            "balance_after",
            "note",
            "supplier",
            "supplier_name",
            "created_by",
            "created_at",
        ]
        read_only_fields = fields


class RecordMovementSerializer(serializers.Serializer):
    """Input shape of a movement request.

    Input and output differ (quantity vs quantity_change), so they get separate
    serializers. This one checks types; business rules live in the service.
    """

    kind = serializers.ChoiceField(choices=StockMovement.Kind.choices)
    quantity = serializers.IntegerField(min_value=-MAX_QUANTITY, max_value=MAX_QUANTITY)
    note = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    # Only checks that the supplier exists; whether it may supply is a service rule.
    supplier = serializers.PrimaryKeyRelatedField(
        queryset=Supplier.objects.all(), required=False, allow_null=True, default=None
    )


class InventorySummarySerializer(serializers.Serializer):
    item_count = serializers.IntegerField()
    total_units = serializers.IntegerField()
    stock_value = serializers.DecimalField(max_digits=20, decimal_places=2)
    low_stock_count = serializers.IntegerField()


class CurrentUserSerializer(serializers.Serializer):
    """Output shape of GET auth/me/. Read-only: built from the request user, never input."""

    username = serializers.CharField(read_only=True)
    is_staff = serializers.BooleanField(read_only=True)
    can_record_movement = serializers.BooleanField(read_only=True)
