"""HTTP layer. Views stay thin: authorise, validate, delegate, serialise."""

import csv
from decimal import Decimal

from django.db.models import Count, DecimalField, F, Sum, Value
from django.db.models.functions import Coalesce
from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.authtoken.views import ObtainAuthToken
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from catalog import services
from catalog.api.filters import ItemFilter, StockMovementFilter
from catalog.api.permissions import CanRecordMovement
from catalog.api.serializers import (
    CategorySerializer,
    CurrentUserSerializer,
    InventorySummarySerializer,
    ItemSerializer,
    RecordMovementSerializer,
    StockMovementSerializer,
)
from catalog.models import LOW_STOCK, Category, Item, StockMovement
from common.permissions import IsStaffOrReadOnly

CSV_COLUMNS = ["id", "sku", "name", "category", "price", "stock", "is_active"]
# Spreadsheet apps run a cell starting with these characters as a formula.
_FORMULA_PREFIXES = ("=", "+", "-", "@")


def _csv_safe(value):
    """Neutralise CSV formula injection by prefixing risky text cells with an apostrophe."""
    if isinstance(value, str) and value.startswith(_FORMULA_PREFIXES):
        return "'" + value
    return value


class LoginView(ObtainAuthToken):
    """Exchange username and password for a token. Throttled against guessing."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class CurrentUserView(APIView):
    """Who the caller is, and which actions the UI may offer them."""

    @extend_schema(responses=CurrentUserSerializer)
    def get(self, request):
        user = request.user
        payload = {
            "username": user.get_username(),
            "is_staff": user.is_staff,
            "can_record_movement": user.has_perm("catalog.add_stockmovement"),
        }
        return Response(CurrentUserSerializer(payload).data)


class LogoutView(APIView):
    """Delete the caller's token. Other tokens and sessions are not touched."""

    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CategoryViewSet(viewsets.ModelViewSet):
    # annotate() counts in one SQL query instead of one extra query per category.
    queryset = Category.objects.annotate(item_count=Count("items")).order_by("name")
    serializer_class = CategorySerializer
    permission_classes = [IsStaffOrReadOnly]
    search_fields = ["name", "description"]
    ordering_fields = ["name", "created_at", "item_count"]


class ItemViewSet(viewsets.ModelViewSet):
    # select_related() JOINs the category, preventing the "N+1 queries" problem.
    queryset = Item.objects.select_related("category")
    serializer_class = ItemSerializer
    permission_classes = [IsStaffOrReadOnly]
    filterset_class = ItemFilter
    search_fields = ["sku", "name", "description"]
    ordering_fields = ["name", "price", "stock", "created_at"]

    @extend_schema(responses=ItemSerializer(many=True))
    @action(detail=False, url_path="low-stock")
    def low_stock(self, request):
        """Active items at or below their reorder level."""
        queryset = self.filter_queryset(self.get_queryset()).active().low_stock()
        page = self.paginate_queryset(queryset)
        return self.get_paginated_response(self.get_serializer(page, many=True).data)

    @extend_schema(responses=InventorySummarySerializer, filters=True)
    @action(detail=False, pagination_class=None)
    def summary(self, request):
        """Totals for active items. Accepts the same filters as the list."""
        money = DecimalField(max_digits=20, decimal_places=2)
        # aggregate() makes the database do the maths over all matching rows.
        totals = (
            self.filter_queryset(self.get_queryset())
            .active()
            .aggregate(
                item_count=Count("pk"),
                total_units=Coalesce(Sum("stock"), 0),
                stock_value=Coalesce(
                    Sum(F("price") * F("stock"), output_field=money),
                    Value(Decimal("0")),
                    output_field=money,
                ),
                low_stock_count=Count("pk", filter=LOW_STOCK),
            )
        )
        return Response(InventorySummarySerializer(totals).data)

    @extend_schema(responses={(200, "text/csv"): OpenApiTypes.STR}, filters=True)
    @action(detail=False, pagination_class=None)
    def export(self, request):
        """CSV of items. Accepts the same filters and ordering as the list."""
        queryset = self.filter_queryset(self.get_queryset())
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="items.csv"'
        writer = csv.writer(response)
        writer.writerow(CSV_COLUMNS)
        for item in queryset.iterator():
            writer.writerow(
                [
                    _csv_safe(value)
                    for value in (
                        item.pk,
                        item.sku,
                        item.name,
                        item.category.name,
                        item.price,
                        item.stock,
                        item.is_active,
                    )
                ]
            )
        return response

    @extend_schema(request=RecordMovementSerializer, responses={201: StockMovementSerializer})
    @action(detail=True, methods=["post"], permission_classes=[CanRecordMovement])
    def movements(self, request, pk=None):
        """Receive, issue or adjust stock for one item."""
        item = self.get_object()  # gives a 404 for unknown ids
        payload = RecordMovementSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        movement = services.record_movement(
            item_id=item.pk, user=request.user, **payload.validated_data
        )
        return Response(StockMovementSerializer(movement).data, status=status.HTTP_201_CREATED)


class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    """The ledger. ReadOnly means there are no update or delete routes at all."""

    queryset = StockMovement.objects.select_related("item", "supplier", "created_by")
    serializer_class = StockMovementSerializer
    filterset_class = StockMovementFilter
    search_fields = ["item__sku", "note"]
    ordering_fields = ["created_at"]
