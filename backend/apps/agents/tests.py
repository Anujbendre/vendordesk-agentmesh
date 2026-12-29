"""Tests for public VendorDesk API route matching."""

from django.test import SimpleTestCase
from django.urls import resolve


class PublicApiRouteTests(SimpleTestCase):
    """Verify public API routes accept paths with and without trailing slashes."""

    def test_api_routes_match_both_slash_forms(self) -> None:
        routes = {
            "/api/agents/supplier-a": "supplier-a",
            "/api/agents/supplier-b": "supplier-b",
            "/api/agents/policy-check": "policy-check",
            "/api/requests/save": "save-request",
            "/api/logs/save": "save-agent-logs",
            "/api/po/save": "save-purchase-order",
            "/api/ml/evaluate": "ml-evaluate",
        }

        for route, expected_name in routes.items():
            for path in (route, f"{route}/"):
                with self.subTest(path=path):
                    self.assertEqual(resolve(path).url_name, expected_name)
