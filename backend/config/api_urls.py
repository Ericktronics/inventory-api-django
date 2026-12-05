"""Version 1 of the API: one router, so the API root lists every app's resources."""

from django.urls import path
from rest_framework.routers import DefaultRouter

from catalog.api.urls import router as catalog_router
from catalog.api.views import CurrentUserView, LoginView, LogoutView
from suppliers.api.urls import router as suppliers_router

router = DefaultRouter()
for app_router in (catalog_router, suppliers_router):
    for prefix, viewset, basename in app_router.registry:
        router.register(prefix, viewset, basename)  # register() rejects duplicate names

urlpatterns = [
    path("auth/token/", LoginView.as_view(), name="auth-token"),
    path("auth/me/", CurrentUserView.as_view(), name="auth-me"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    *router.urls,
]
