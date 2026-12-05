"""Who we buy from. This app knows nothing about the catalog; the catalog points here."""

from django.db import models
from django.db.models.functions import Lower

from common.models import TimestampedModel

DUPLICATE_NAME_MESSAGE = "A supplier with this name already exists."


class Supplier(TimestampedModel):
    name = models.CharField(max_length=150)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    # "Soft delete": stop buying from a supplier while keeping the history.
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name", "pk"]
        constraints = [
            # "Acme" and "ACME" are the same company.
            models.UniqueConstraint(
                Lower("name"),
                name="supplier_name_unique_ci",
                violation_error_message=DUPLICATE_NAME_MESSAGE,
            ),
        ]

    def __str__(self):
        return self.name
