"""Back-office UI. Note that it respects the same rules as the API."""

from django.contrib import admin

from catalog.models import Category, Item, StockMovement


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "created_at"]
    search_fields = ["name"]


@admin.register(Item)
class ItemAdmin(admin.ModelAdmin):
    list_display = ["sku", "name", "category", "price", "stock", "reorder_level", "is_active"]
    list_filter = ["is_active", "category"]
    list_select_related = ["category"]  # avoids one query per row
    search_fields = ["sku", "name"]
    readonly_fields = ["stock", "created_at", "updated_at"]


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    """Read-only: an audit log that can be edited is not an audit log."""

    list_display = [
        "created_at",
        "item",
        "kind",
        "quantity_change",
        "balance_after",
        "supplier",
        "created_by",
    ]
    list_filter = ["kind", "supplier"]
    list_select_related = ["item", "supplier", "created_by"]
    search_fields = ["item__sku", "note"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
