"""Business-rule errors.

They know nothing about HTTP, so the service layer can be reused from a command,
a background job or a test. catalog/api/exception_handler.py maps them to HTTP.
"""


class DomainError(Exception):
    code = "domain_error"


class InvalidMovement(DomainError):
    """The request itself makes no sense (e.g. issuing -5 units)."""

    code = "invalid_movement"


class StockConflict(DomainError):
    """The request is valid but clashes with the current state."""

    code = "stock_conflict"


class InsufficientStock(StockConflict):
    code = "insufficient_stock"


class InactiveItem(StockConflict):
    code = "inactive_item"


class InactiveSupplier(StockConflict):
    code = "inactive_supplier"
