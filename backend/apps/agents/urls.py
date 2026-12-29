"""URL routes for VendorDesk AgentMesh procurement agents."""

from django.urls import path

from apps.agents import views


# Map each agent endpoint to its corresponding POST view.
urlpatterns = [
    path("supplier-a", views.supplier_a, name="supplier-a"),
    path("supplier-b", views.supplier_b, name="supplier-b"),
    path("policy-check", views.policy_check, name="policy-check"),
]
