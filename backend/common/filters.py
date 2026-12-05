"""Filter backends shared by every app."""

from rest_framework.filters import OrderingFilter


class StableOrderingFilter(OrderingFilter):
    """Always break ties by primary key.

    If many rows share a price and the order among them is undefined, a row can
    appear on two pages, or on none.
    """

    def get_ordering(self, request, queryset, view):
        ordering = super().get_ordering(request, queryset, view)
        return [*ordering, "pk"] if ordering else ordering
