"""HTTP endpoints for VendorDesk AgentMesh procurement agents."""

import json
import math
from typing import Any

from django.http import HttpRequest, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST


# Restrict demo GST calculations to commonly used Indian GST rate slabs.
GST_RATE_SLABS = {0, 5, 12, 18, 28}


def _read_json_payload(request: HttpRequest) -> dict[str, Any] | None:
    """Return a JSON object from the request body, or None for invalid input."""
    # Decode the request body as JSON and report malformed JSON to the caller.
    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None

    # Agent inputs must be JSON objects so their fields can be validated.
    if not isinstance(payload, dict):
        return None

    return payload


def _positive_number(payload: dict[str, Any], field_name: str) -> float | None:
    """Return a positive numeric field value, excluding boolean values."""
    # Read the requested field without accepting a missing value.
    value = payload.get(field_name)

    # JSON booleans are Python integers, so reject them explicitly.
    if isinstance(value, bool):
        return None

    # Require a finite positive number before using it in quote calculations.
    if not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
        return None

    return float(value)


def _positive_integer(payload: dict[str, Any], field_name: str) -> int | None:
    """Return a positive integer field value."""
    # Read the requested field and reject booleans despite their integer type.
    value = payload.get(field_name)
    if isinstance(value, bool):
        return None

    # Require a positive whole number for quantities and deadline days.
    if not isinstance(value, int) or value <= 0:
        return None

    return value


def _supplier_quote(
    request: HttpRequest,
    supplier_name: str,
    unit_rate: float,
    delivery_days: int,
) -> JsonResponse:
    """Build a sample supplier quote from the submitted procurement request."""
    # Parse the JSON body before reading procurement request details.
    payload = _read_json_payload(request)
    if payload is None:
        return JsonResponse(
            {"error": "Request body must be a valid JSON object."},
            status=400,
        )

    # Require a non-empty item name for the quote response.
    item = payload.get("item")
    if not isinstance(item, str) or not item.strip():
        return JsonResponse(
            {"error": "The item field must be a non-empty string."},
            status=400,
        )

    # Validate the quantity, budget, and requested deadline.
    quantity = _positive_integer(payload, "quantity")
    budget = _positive_number(payload, "budget")
    deadline_days = _positive_integer(payload, "deadline_days")
    if quantity is None or budget is None or deadline_days is None:
        return JsonResponse(
            {
                "error": (
                    "Quantity, budget, and deadline_days must be positive "
                    "numbers, with quantity and deadline_days as integers."
                )
            },
            status=400,
        )

    # Calculate the sample quote subtotal before any GST is applied.
    quote_price = round(unit_rate * quantity, 2)

    # Explain whether the sample quote meets the submitted budget and deadline.
    notes = ["Illustrative sample quote; confirm price and availability with the supplier."]
    if quote_price <= budget:
        notes.append("Quote subtotal is within the provided budget.")
    else:
        notes.append("Quote subtotal is above the provided budget.")
    if delivery_days <= deadline_days:
        notes.append("Estimated delivery meets the requested deadline.")
    else:
        notes.append("Estimated delivery is later than the requested deadline.")

    # Return supplier, item, quote, timing, and evaluation notes as JSON.
    return JsonResponse(
        {
            "supplier": supplier_name,
            "item": item.strip(),
            "quantity": quantity,
            "quote_price": quote_price,
            "unit_rate": unit_rate,
            "delivery_days": delivery_days,
            "notes": notes,
        }
    )


@csrf_exempt
@require_POST
def supplier_a(request: HttpRequest) -> JsonResponse:
    """Return an illustrative Supplier A quote."""
    # Use the demo rate and delivery estimate configured for Supplier A.
    return _supplier_quote(
        request=request,
        supplier_name="Supplier A",
        unit_rate=125.0,
        delivery_days=3,
    )


@csrf_exempt
@require_POST
def supplier_b(request: HttpRequest) -> JsonResponse:
    """Return an illustrative Supplier B quote."""
    # Use the demo rate and delivery estimate configured for Supplier B.
    return _supplier_quote(
        request=request,
        supplier_name="Supplier B",
        unit_rate=119.0,
        delivery_days=5,
    )


@csrf_exempt
@require_POST
def policy_check(request: HttpRequest) -> JsonResponse:
    """Check a quoted subtotal against budget, deadline, and GST inputs."""
    # Parse the JSON body before reading quote and policy details.
    payload = _read_json_payload(request)
    if payload is None:
        return JsonResponse(
            {"error": "Request body must be a valid JSON object."},
            status=400,
        )

    # Validate the quote subtotal, budget, deadline, delivery, and GST rate.
    quote_price = _positive_number(payload, "quote_price")
    budget = _positive_number(payload, "budget")
    deadline_days = _positive_integer(payload, "deadline_days")
    delivery_days = _positive_integer(payload, "delivery_days")
    gst_rate = payload.get("gst_rate_percent")
    if (
        quote_price is None
        or budget is None
        or deadline_days is None
        or delivery_days is None
        or isinstance(gst_rate, bool)
        or not isinstance(gst_rate, (int, float))
        or gst_rate < 0
        or gst_rate > 100
    ):
        return JsonResponse(
            {
                "error": (
                    "Provide positive quote_price and budget values, positive "
                    "integer deadline_days and delivery_days, and a "
                    "gst_rate_percent between 0 and 100."
                )
            },
            status=400,
        )

    # Compute GST on the quoted subtotal and the resulting payable total.
    gst_amount = round(quote_price * float(gst_rate) / 100, 2)
    total_with_gst = round(quote_price + gst_amount, 2)

    # Collect every policy condition that needs attention.
    reasons = []
    if gst_rate not in GST_RATE_SLABS:
        reasons.append("GST rate does not match a supported standard slab.")
    if total_with_gst > budget:
        reasons.append("Total including GST exceeds the provided budget.")
    if delivery_days > deadline_days:
        reasons.append("Estimated delivery is later than the requested deadline.")

    # Mark the quote as passing only when all supplied policy checks pass.
    status = "pass" if not reasons else "warning"
    if not reasons:
        reasons.append("Quoted total, delivery timeline, and GST rate meet the checks.")

    # Return the GST breakdown and policy decision as JSON.
    return JsonResponse(
        {
            "status": status,
            "quote_price": round(quote_price, 2),
            "gst_rate_percent": float(gst_rate),
            "gst_amount": gst_amount,
            "total_with_gst": total_with_gst,
            "budget": round(budget, 2),
            "deadline_days": deadline_days,
            "delivery_days": delivery_days,
            "reasons": reasons,
        }
    )
