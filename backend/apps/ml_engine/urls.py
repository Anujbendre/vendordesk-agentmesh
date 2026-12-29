"""URL routes for VendorDesk AgentMesh ML endpoints."""

from django.urls import re_path

from apps.ml_engine import views


# Expose the quote evaluation and summary endpoint under the ML API prefix.
urlpatterns = [
    re_path(r"^evaluate/?$", views.evaluate, name="ml-evaluate"),
]
