from suppliers.models import Supplier


def make_supplier(name="Acme", **overrides):
    return Supplier.objects.create(name=name, **overrides)
