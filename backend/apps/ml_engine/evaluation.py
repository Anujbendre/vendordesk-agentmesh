"""Quote anomaly detection and procurement vendor risk scoring."""

import math
from typing import Any


# Rates at or above this deviation from the average are flagged as unusual.
ANOMALY_RATE_DEVIATION_PERCENT = 20.0

# Quote totals differing from unit rate times quantity by more than this are flagged.
ANOMALY_TOTAL_DIFFERENCE_PERCENT = 5.0


def _positive_number(value: Any, field_name: str) -> float:
    """Validate and return a finite positive numeric input."""
    # Reject booleans because Python treats them as integers.
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{field_name} must be a positive number.")

    # Convert once so the output and all later arithmetic use the same type.
    try:
        number = float(value)
    except OverflowError as error:
        raise ValueError(f"{field_name} must be a finite positive number.") from error

    # Reject zero, negative, and non-finite amounts before computing scores.
    if not math.isfinite(number) or number <= 0:
        raise ValueError(f"{field_name} must be a finite positive number.")

    return number


def _evaluate_supplier(
    supplier_name: str,
    quote: Any,
    quantity: int,
    budget: float,
    average_rate: float,
) -> dict[str, Any]:
    """Calculate one supplier's anomaly indicators and risk score."""
    # Require each supplier quote to be a JSON object with a unit rate.
    if not isinstance(quote, dict):
        raise ValueError(f"{supplier_name} quote must be an object.")
    unit_rate = _positive_number(quote.get("unit_rate"), f"{supplier_name} unit_rate")

    # Calculate an expected total and reject values beyond normal numeric range.
    try:
        expected_total = unit_rate * quantity
    except OverflowError as error:
        raise ValueError(f"{supplier_name} quote total is too large.") from error
    if not math.isfinite(expected_total):
        raise ValueError(f"{supplier_name} quote total is too large.")

    # Use the supplied quote total or calculate it from unit rate and quantity.
    supplied_total = quote.get("quote_price")
    if supplied_total is None:
        quote_price = round(expected_total, 2)
    else:
        quote_price = _positive_number(
            supplied_total,
            f"{supplier_name} quote_price",
        )

    # Compare the supplier's unit rate with the submitted average rate.
    rate_deviation_percent = abs(unit_rate - average_rate) / average_rate * 100
    rate_deviation_percent = round(rate_deviation_percent, 2)

    # Compare the quote total with the total implied by its unit rate.
    total_difference_percent = abs(quote_price - expected_total) / expected_total * 100
    total_difference_percent = round(total_difference_percent, 2)

    # Record whether this quote exceeds the budget provided for the request.
    exceeds_budget = quote_price > budget

    # Give a risk score for rate deviation, budget overrun, and total mismatch.
    risk_score = min(60, round(rate_deviation_percent * 1.5))
    if exceeds_budget:
        risk_score += 40
    if total_difference_percent > ANOMALY_TOTAL_DIFFERENCE_PERCENT:
        risk_score += 20
    risk_score = min(risk_score, 100)

    # Convert the numeric score to a simple procurement risk category.
    if risk_score < 30:
        risk_level = "low"
    elif risk_score < 60:
        risk_level = "medium"
    else:
        risk_level = "high"

    # Flag notable price differences and give each flag a readable explanation.
    reasons = []
    if rate_deviation_percent >= ANOMALY_RATE_DEVIATION_PERCENT:
        reasons.append(
            f"Unit rate differs from the average by {rate_deviation_percent}%."
        )
    if exceeds_budget:
        reasons.append("Quote total exceeds the procurement budget.")
    if total_difference_percent > ANOMALY_TOTAL_DIFFERENCE_PERCENT:
        reasons.append("Quote total differs from unit rate times quantity.")

    # Report when none of the anomaly thresholds were reached.
    if not reasons:
        reasons.append("No price anomaly was found using the configured thresholds.")

    # Return the values needed for comparing this supplier with the other quote.
    return {
        "unit_rate": round(unit_rate, 2),
        "quote_price": round(quote_price, 2),
        "average_rate_deviation_percent": rate_deviation_percent,
        "total_difference_percent": total_difference_percent,
        "exceeds_budget": exceeds_budget,
        "price_anomaly": bool(
            exceeds_budget
            or rate_deviation_percent >= ANOMALY_RATE_DEVIATION_PERCENT
            or total_difference_percent > ANOMALY_TOTAL_DIFFERENCE_PERCENT
        ),
        "risk_score": risk_score,
        "risk_level": risk_level,
        "reasons": reasons,
    }


def evaluate_vendor_quotes(payload: dict[str, Any]) -> dict[str, Any]:
    """Compare Supplier A and Supplier B quotes with budget and average rate."""
    # Validate shared request fields before evaluating either supplier.
    if not isinstance(payload, dict):
        raise ValueError("Request body must be a JSON object.")

    item = payload.get("item")
    if not isinstance(item, str) or not item.strip():
        raise ValueError("item must be a non-empty string.")

    quantity = payload.get("quantity")
    if isinstance(quantity, bool) or not isinstance(quantity, int) or quantity <= 0:
        raise ValueError("quantity must be a positive integer.")
    try:
        quantity_is_finite = math.isfinite(float(quantity))
    except OverflowError:
        quantity_is_finite = False
    if not quantity_is_finite:
        raise ValueError("quantity must be within the supported numeric range.")

    budget = _positive_number(payload.get("budget"), "budget")
    average_rate = _positive_number(payload.get("average_rate"), "average_rate")

    # Score both supplier quotes against the same procurement request.
    supplier_a = _evaluate_supplier(
        "Supplier A",
        payload.get("supplier_a"),
        quantity,
        budget,
        average_rate,
    )
    supplier_b = _evaluate_supplier(
        "Supplier B",
        payload.get("supplier_b"),
        quantity,
        budget,
        average_rate,
    )

    # Return normalized request details and each supplier's evaluation.
    return {
        "item": item.strip(),
        "quantity": quantity,
        "budget": round(budget, 2),
        "average_rate": round(average_rate, 2),
        "suppliers": {
            "supplier_a": supplier_a,
            "supplier_b": supplier_b,
        },
    }
