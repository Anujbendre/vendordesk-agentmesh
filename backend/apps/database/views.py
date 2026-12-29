"""MongoDB persistence endpoints for VendorDesk AgentMesh."""

import json
from collections.abc import Callable
from typing import Any

from bson.errors import InvalidDocument
from django.http import HttpRequest, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from pymongo.collection import Collection
from pymongo.errors import PyMongoError

from apps.database.db import (
    get_agent_logs_collection,
    get_purchase_orders_collection,
    get_requests_collection,
)


def _read_json_object(request: HttpRequest) -> dict[str, Any] | None:
    """Parse the request body and return a JSON object."""
    # Decode the request body and report malformed JSON to the view.
    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None

    # MongoDB records must be JSON objects rather than arrays or scalar values.
    if not isinstance(payload, dict):
        return None

    return payload


def _insert_document(
    payload: dict[str, Any],
    collection_getter: Callable[[], Collection[Any]],
) -> JsonResponse:
    """Insert one document and return its MongoDB identifier."""
    # Resolve the requested collection and insert the supplied record.
    try:
        collection = collection_getter()
        insert_result = collection.insert_one(payload)
    except (PyMongoError, ValueError) as error:
        # Return a clear service response when MongoDB cannot accept the record.
        return JsonResponse(
            {
                "error": "MongoDB is unavailable. This record was not saved.",
                "details": type(error).__name__,
            },
            status=503,
        )
    except InvalidDocument:
        # Reject records that PyMongo cannot encode as MongoDB documents.
        return JsonResponse(
            {"error": "The submitted record cannot be stored as a MongoDB document."},
            status=400,
        )

    # Return the inserted identifier as text for the frontend response.
    return JsonResponse(
        {
            "saved": True,
            "id": str(insert_result.inserted_id),
        },
        status=201,
    )


@csrf_exempt
@require_POST
def save_request(request: HttpRequest) -> JsonResponse:
    """Save one procurement requirement to the requests collection."""
    # Parse the submitted procurement requirement before accessing MongoDB.
    payload = _read_json_object(request)
    if payload is None:
        return JsonResponse(
            {"error": "Request body must be a valid JSON object."},
            status=400,
        )

    # Insert the requirement using the shared requests collection helper.
    return _insert_document(payload, get_requests_collection)


@csrf_exempt
@require_POST
def save_agent_logs(request: HttpRequest) -> JsonResponse:
    """Save a list of workflow trace entries to the agent_logs collection."""
    # Parse the submitted log record before accessing MongoDB.
    payload = _read_json_object(request)
    if payload is None:
        return JsonResponse(
            {"error": "Request body must be a valid JSON object."},
            status=400,
        )

    # Require the logs field to be a list of step-by-step trace entries.
    logs = payload.get("logs")
    if not isinstance(logs, list):
        return JsonResponse(
            {"error": "The logs field must be a list."},
            status=400,
        )

    # Insert the trace list using the shared agent_logs collection helper.
    return _insert_document(payload, get_agent_logs_collection)


@csrf_exempt
@require_POST
def save_purchase_order(request: HttpRequest) -> JsonResponse:
    """Save a purchase order draft and its approval status."""
    # Parse the submitted order draft before accessing MongoDB.
    payload = _read_json_object(request)
    if payload is None:
        return JsonResponse(
            {"error": "Request body must be a valid JSON object."},
            status=400,
        )

    # Require an approval status so the saved order records its review state.
    approval_status = payload.get("approval_status")
    if not isinstance(approval_status, str) or not approval_status.strip():
        return JsonResponse(
            {"error": "The purchase order draft must include approval_status."},
            status=400,
        )

    # Insert the draft using the shared purchase_orders collection helper.
    return _insert_document(payload, get_purchase_orders_collection)
