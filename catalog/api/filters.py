"""Query-string filtering, e.g. /items/?category=1&min_price=10&ordering=-price"""

import django_filters

from catalog.models import Item, StockMovement


class ItemFilter(django_filters.FilterSet):
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr="lte")

    class Meta:
        model = Item
        fields = ["category", "is_active"]


class StockMovementFilter(django_filters.FilterSet):
    since = django_filters.IsoDateTimeFilter(field_name="created_at", lookup_expr="gte")

    class Meta:
        model = StockMovement
        fields = ["item", "kind", "supplier"]
