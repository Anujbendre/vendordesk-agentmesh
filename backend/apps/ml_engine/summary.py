"""Purchase order summary generation with an optional OpenAI-compatible API."""

import json
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


# Use a small default model for optional procurement summary generation.
LLM_API_URL = "https://api.openai.com/v1/chat/completions"
LLM_MODEL = "gpt-4o-mini"


class SummaryServiceError(Exception):
    """Raised when an optional LLM summary request cannot be completed."""


def _format_money(value: Any) -> str:
    """Format a numeric amount for the rule-based summary."""
    # Render valid numeric amounts consistently and avoid failing on absent data.
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return f"{value:,.2f}"
    return "not provided"


def _rule_based_summary(purchase_order: dict[str, Any]) -> str:
    """Create a readable purchase-order summary without an external API."""
    # Read the optional purchase order and comparison fields for the summary.
    order = purchase_order.get("purchase_order")
    if not isinstance(order, dict):
        order = purchase_order

    item = order.get("item", purchase_order.get("item", "unspecified item"))
    quantity = order.get("quantity", purchase_order.get("quantity", "not provided"))
    budget = _format_money(order.get("budget", purchase_order.get("budget")))

    # Start with the requested item, quantity, and budget for the draft summary.
    summary_parts = [
        f"Draft procurement summary for {quantity} {item}.",
        f"Budget: {budget}.",
    ]

    # Include quote totals and risk levels for both suppliers when available.
    suppliers = purchase_order.get("suppliers", {})
    if isinstance(suppliers, dict):
        supplier_labels = (
            ("supplier_a", "Supplier A"),
            ("supplier_b", "Supplier B"),
        )
        for supplier_key, supplier_name in supplier_labels:
            supplier = suppliers.get(supplier_key)
            if not isinstance(supplier, dict):
                continue

            quote_price = _format_money(supplier.get("quote_price"))
            risk_level = supplier.get("risk_level", "not evaluated")
            summary_parts.append(
                f"{supplier_name} quote: {quote_price}; risk: {risk_level}."
            )

    # State when the summary has no quote comparisons to report.
    if len(summary_parts) == 2:
        summary_parts.append("Supplier quote comparisons were not provided.")

    # Make clear that the generated text is a draft and does not place an order.
    summary_parts.append("This is a draft summary; no purchase order has been placed.")
    return " ".join(summary_parts)


def _llm_summary(purchase_order: dict[str, Any], api_key: str) -> str:
    """Request a factual purchase order summary from the configured LLM API."""
    # Serialize only the purchase details and evaluation results for the prompt.
    order_details = json.dumps(purchase_order, ensure_ascii=True, indent=2)
    request_body = {
        "model": LLM_MODEL,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Write a concise B2B procurement purchase order draft "
                    "summary. Use only facts in the provided JSON. Do not "
                    "claim that an order was placed."
                ),
            },
            {
                "role": "user",
                "content": order_details,
            },
        ],
        "temperature": 0.2,
    }

    # Build the API request with the key supplied by the caller.
    request = Request(
        LLM_API_URL,
        data=json.dumps(request_body).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )

    # Send the request and parse the provider's JSON response.
    try:
        with urlopen(request, timeout=20) as response:
            response_data = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        raise SummaryServiceError(
            f"LLM summary request failed with HTTP status {error.code}."
        ) from error
    except (URLError, TimeoutError, json.JSONDecodeError, UnicodeDecodeError) as error:
        raise SummaryServiceError("LLM summary request could not be completed.") from error

    # Extract the summary text and report an unexpected response shape clearly.
    try:
        summary = response_data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as error:
        raise SummaryServiceError("LLM response did not contain summary text.") from error

    # Require non-empty text before returning the generated summary.
    if not isinstance(summary, str) or not summary.strip():
        raise SummaryServiceError("LLM response did not contain summary text.")

    return summary.strip()


def generate_po_summary(
    purchase_order: dict[str, Any],
    api_key: str | None = None,
) -> tuple[str, str]:
    """Return a summary and its source: rule_based or llm."""
    # Use the rule-based summary so demos work when no API key is supplied.
    if not api_key:
        return _rule_based_summary(purchase_order), "rule_based"

    # Use the optional LLM only when the caller provides a non-empty API key.
    return _llm_summary(purchase_order, api_key), "llm"
