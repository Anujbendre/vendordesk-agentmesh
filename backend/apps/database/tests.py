"""Tests for VendorDesk AgentMesh MongoDB save endpoints."""

import json
from unittest.mock import Mock, patch

from django.test import TestCase
from pymongo.errors import ServerSelectionTimeoutError


class MongoSaveEndpointTests(TestCase):
    """Verify save routes write the expected records and report failures."""

    def _mock_collection(self, inserted_id: str) -> Mock:
        # Return a collection mock with a predictable inserted document ID.
        collection = Mock()
        collection.insert_one.return_value.inserted_id = inserted_id
        return collection

    @patch("apps.database.views.get_requests_collection")
    def test_saves_requirement(self, get_collection: Mock) -> None:
        # Submit a procurement requirement to its public save route.
        requirement = {
            "item": "Office supply units",
            "quantity": 24,
            "budget": 4000,
        }
        collection = self._mock_collection("request-123")
        get_collection.return_value = collection

        response = self.client.post(
            "/api/requests/save/",
            data=json.dumps(requirement),
            content_type="application/json",
        )

        # Confirm the requirement was inserted and its ID was returned.
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), {"saved": True, "id": "request-123"})
        collection.insert_one.assert_called_once_with(requirement)

    @patch("apps.database.views.get_agent_logs_collection")
    def test_saves_agent_logs(self, get_collection: Mock) -> None:
        # Submit the completed workflow trace as a list of log entries.
        payload = {
            "logs": [
                {"step": "supplier-a", "status": "completed"},
                {"step": "ml-evaluate", "status": "completed"},
            ]
        }
        collection = self._mock_collection("logs-123")
        get_collection.return_value = collection

        response = self.client.post(
            "/api/logs/save/",
            data=json.dumps(payload),
            content_type="application/json",
        )

        # Confirm the log entries were inserted in the agent_logs collection.
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["id"], "logs-123")
        collection.insert_one.assert_called_once_with(payload)

    @patch("apps.database.views.get_purchase_orders_collection")
    def test_saves_purchase_order_with_approval_status(
        self,
        get_collection: Mock,
    ) -> None:
        # Submit a draft including its policy-derived approval status.
        purchase_order = {
            "supplier": "Supplier B",
            "total_with_gst": 3370.08,
            "approval_status": "pending_approval",
        }
        collection = self._mock_collection("po-123")
        get_collection.return_value = collection

        response = self.client.post(
            "/api/po/save/",
            data=json.dumps(purchase_order),
            content_type="application/json",
        )

        # Confirm the complete draft and approval status were stored.
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["id"], "po-123")
        collection.insert_one.assert_called_once_with(purchase_order)

    @patch("apps.database.views.get_requests_collection")
    def test_reports_mongodb_unavailable(self, get_collection: Mock) -> None:
        # Simulate MongoDB failing to accept a record.
        collection = Mock()
        collection.insert_one.side_effect = ServerSelectionTimeoutError(
            "MongoDB is not available."
        )
        get_collection.return_value = collection

        response = self.client.post(
            "/api/requests/save/",
            data=json.dumps({"item": "Office supply units"}),
            content_type="application/json",
        )

        # Return a service error without claiming the record was saved.
        self.assertEqual(response.status_code, 503)
        self.assertNotIn("saved", response.json())
        self.assertIn("MongoDB is unavailable", response.json()["error"])
