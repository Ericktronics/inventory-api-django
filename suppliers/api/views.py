from rest_framework import viewsets

from common.permissions import IsStaffOrReadOnly
from suppliers.api.serializers import SupplierSerializer
from suppliers.models import Supplier


class SupplierViewSet(viewsets.ModelViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [IsStaffOrReadOnly]
    filterset_fields = ["is_active"]
    search_fields = ["name", "email"]
    ordering_fields = ["name", "created_at"]
