"""URL routes for VendorDesk AgentMesh procurement agents."""

from django.urls import re_path

from apps.agents import views


# Map each agent endpoint to its corresponding POST view.
urlpatterns = [
    re_path(r"^supplier-a/?$", views.supplier_a, name="supplier-a"),
    re_path(r"^supplier-b/?$", views.supplier_b, name="supplier-b"),
    re_path(r"^policy-check/?$", views.policy_check, name="policy-check"),
]
