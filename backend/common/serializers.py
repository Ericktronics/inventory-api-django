"""Serializer building blocks shared across apps."""

from rest_framework import serializers
from rest_framework.fields import empty


class ActiveFlagField(serializers.BooleanField):
    """An `is_active` flag that keeps the model default when a new record omits it.

    DRF treats a boolean missing from form data as False, because an unchecked HTML
    checkbox is not submitted. So `curl -d name=Acme` would create an inactive record.
    Updates keep DRF's behaviour, so unchecking the box in the browsable API works.
    """

    def get_value(self, dictionary):
        if self.root.instance is None and self.field_name not in dictionary:
            return empty
        return super().get_value(dictionary)
