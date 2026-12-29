"""HTTP endpoints for quote evaluation and procurement summaries."""

import json
from typing import Any

from django.http import HttpRequest, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from apps.ml_engine.evaluation import evaluate_vendor_quotes
from apps.ml_engine.summary import SummaryServiceError, generate_po_summary


def _read_json_payload(request: HttpRequest) -> dict[str, Any] | None:
    """Parse the request body as a JSON object."""
    # Decode the request body and return None when its JSON is malformed.
    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None

    # Require an object so the evaluator can read named procurement fields.
    if not isinstance(payload, dict):
        return None

    return payload


@csrf_exempt
@require_POST
def evaluate(request: HttpRequest) -> JsonResponse:
    """Evaluate two supplier quotes and generate a draft PO summary."""
    # Parse JSON before reading quote details or the optional API key.
    payload = _read_json_payload(request)
    if payload is None:
        return JsonResponse(
            {"error": "Request body must be a valid JSON object."},
            status=400,
        )

    # Validate the optional key as text before passing it to the summary helper.
    api_key = payload.get("llm_api_key")
    if api_key is not None and not isinstance(api_key, str):
        return JsonResponse(
            {"error": "llm_api_key must be a string when provided."},
            status=400,
        )

    # Evaluate both quotes and return input validation errors to the caller.
    try:
        evaluation = evaluate_vendor_quotes(payload)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)

    # Build summary context without including the API key in the summary data.
    summary_context = {}
    for field_name, field_value in payload.items():
        if field_name != "llm_api_key":
            summary_context[field_name] = field_value
    summary_context["suppliers"] = evaluation["suppliers"]

    # Generate a rule-based summary by default or use the optional LLM key.
    try:
        po_summary, summary_source = generate_po_summary(
            summary_context,
            api_key=api_key,
        )
    except SummaryServiceError as error:
        return JsonResponse({"error": str(error)}, status=502)

    # Return quote evaluations and the generated draft summary as JSON.
    return JsonResponse(
        {
            "evaluation": evaluation,
            "po_summary": po_summary,
            "summary_source": summary_source,
        }
    )
