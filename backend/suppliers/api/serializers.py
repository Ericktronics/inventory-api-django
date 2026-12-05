from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from common.serializers import ActiveFlagField
from suppliers.models import DUPLICATE_NAME_MESSAGE, Supplier


class SupplierSerializer(serializers.ModelSerializer):
    name = serializers.CharField(
        max_length=150,
        validators=[
            UniqueValidator(
                queryset=Supplier.objects.all(),
                lookup="iexact",
                message=DUPLICATE_NAME_MESSAGE,
            )
        ],
    )
    is_active = ActiveFlagField(required=False)

    class Meta:
        model = Supplier
        fields = ["id", "name", "email", "phone", "is_active", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]
