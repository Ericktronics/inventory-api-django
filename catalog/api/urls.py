from rest_framework.routers import SimpleRouter

from catalog.api import views

# A router generates the list/detail URLs for each viewset.
# config/api_urls.py mounts them.
router = SimpleRouter()
router.register("categories", views.CategoryViewSet)
router.register("items", views.ItemViewSet)
router.register("movements", views.StockMovementViewSet)
