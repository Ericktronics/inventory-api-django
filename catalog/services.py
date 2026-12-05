"""Service layer: every operation that CHANGES stock goes through here.

Why not put this in a view or serializer? Because the rule "stock and ledger
change together, and stock never goes negative" must hold no matter who calls.
"""

import logging

from django.db import transaction

from catalog.exceptions import InactiveItem, InactiveSupplier, InsufficientStock, InvalidMovement
from catalog.models import Item, StockMovement
from suppliers.models import Supplier

logger = logging.getLogger(__name__)

MAX_QUANTITY = 1_000_000
MAX_STOCK = 2_147_483_647  # upper limit of a PostgreSQL integer column


def _signed_change(kind: str, quantity: int, note: str) -> int:
    """Validate the input and turn (kind, quantity) into a signed stock change."""
    if kind not in StockMovement.Kind.values:
        raise InvalidMovement(f"Unknown movement kind: {kind!r}.")
    if quantity == 0 or abs(quantity) > MAX_QUANTITY:
        raise InvalidMovement(f"Quantity must be non-zero and at most {MAX_QUANTITY}.")
    if kind == StockMovement.Kind.ADJUST:
        if not note.strip():
            raise InvalidMovement("An adjustment needs a note explaining why.")
        return quantity
    if quantity < 0:
        raise InvalidMovement("Use a positive quantity; the kind decides the direction.")
    return quantity if kind == StockMovement.Kind.RECEIVE else -quantity


def _lock_supplier(kind: str, supplier):
    """A supplier is optional, but only an active one can be the source of a receipt.

    Returns a fresh, locked row: the caller's object may be out of date.
    """
    if supplier is None:
        return None
    if kind != StockMovement.Kind.RECEIVE:
        raise InvalidMovement("Only a receipt can name a supplier.")
    supplier = Supplier.objects.select_for_update().get(pk=supplier.pk)
    if not supplier.is_active:
        raise InactiveSupplier(f"{supplier.name} is inactive and cannot supply stock.")
    return supplier


@transaction.atomic  # all statements succeed together or none do
def record_movement(*, item_id: int, kind: str, quantity: int, user, note: str = "", supplier=None):
    """Change an item's stock and write the matching ledger entry.

    Arguments are keyword-only (the `*`) so call sites stay readable.
    """
    change = _signed_change(kind, quantity, note)

    # Lock the row until the transaction ends. Without this, two simultaneous
    # requests could both read stock=5, both issue 5, and both "succeed".
    item = Item.objects.select_for_update().get(pk=item_id)

    if kind == StockMovement.Kind.RECEIVE and not item.is_active:
        raise InactiveItem(f"{item.sku} is inactive and cannot receive stock.")

    supplier = _lock_supplier(kind, supplier)

    new_balance = item.stock + change
    if new_balance < 0:
        raise InsufficientStock(f"{item.sku} has {item.stock} unit(s); cannot remove {-change}.")
    if new_balance > MAX_STOCK:
        raise InvalidMovement("Resulting stock is too large.")

    item.stock = new_balance
    item.save(update_fields=["stock", "updated_at"])

    movement = StockMovement.objects.create(
        item=item,
        kind=kind,
        quantity_change=change,
        balance_after=new_balance,
        note=note.strip(),
        supplier=supplier,
        created_by=user,
    )
    # Log only after the commit, so we never report a change that was rolled back.
    transaction.on_commit(
        lambda: logger.info("stock %s %+d -> %d by %s", item.sku, change, new_balance, user)
    )
    return movement
