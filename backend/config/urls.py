"""Root URL map. Each app owns its own routes; this file only mounts them."""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

urlpatterns = [
    path("admin/", admin.site.urls),
    # Versioned prefix: breaking changes can ship as /api/v2/ without
    # breaking existing clients.
    path("api/v1/", include("config.api_urls")),
    path("api/auth/", include("rest_framework.urls")),  # browsable API login
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]
