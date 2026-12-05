"""Abstract models shared across apps."""

from django.db import models
from django.utils import timezone


class TimestampedModel(models.Model):
    """Abstract base: adds fields to subclasses, creates no table of its own."""

    created_at = models.DateTimeField(default=timezone.now, editable=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
