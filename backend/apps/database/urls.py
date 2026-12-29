"""URL routes for VendorDesk AgentMesh MongoDB persistence."""

from django.urls import re_path

from apps.database import views


# Route frontend save requests to their matching MongoDB collections.
urlpatterns = [
    re_path(r"^requests/save/?$", views.save_request, name="save-request"),
    re_path(r"^logs/save/?$", views.save_agent_logs, name="save-agent-logs"),
    re_path(r"^po/save/?$", views.save_purchase_order, name="save-purchase-order"),
]
