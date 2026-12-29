"""URL routes for VendorDesk AgentMesh MongoDB persistence."""

from django.urls import path

from apps.database import views


# Route frontend save requests to their matching MongoDB collections.
urlpatterns = [
    path("requests/save/", views.save_request, name="save-request"),
    path("logs/save/", views.save_agent_logs, name="save-agent-logs"),
    path("po/save/", views.save_purchase_order, name="save-purchase-order"),
]
