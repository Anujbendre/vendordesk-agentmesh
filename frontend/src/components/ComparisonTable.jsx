// Format procurement amounts using Indian Rupee grouping.
function formatCurrency(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—'
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value)
}

// Show a readable placeholder until an agent has returned a value.
function displayValue(value) {
  if (value === undefined || value === null || value === '') {
    return '—'
  }

  return value
}

// Compare supplier quotes, GST-inclusive costs, delivery, policy, and risk.
export default function ComparisonTable({
  quotes,
  policyResults,
  mlEvaluation,
  recommendedSupplier,
}) {
  // Map both response objects into consistent rows for the comparison table.
  const supplierRows = [
    {
      id: 'supplier-a',
      name: 'Supplier A',
      quote: quotes.supplier_a,
      policy: policyResults.supplier_a,
      risk: mlEvaluation.suppliers.supplier_a,
    },
    {
      id: 'supplier-b',
      name: 'Supplier B',
      quote: quotes.supplier_b,
      policy: policyResults.supplier_b,
      risk: mlEvaluation.suppliers.supplier_b,
    },
  ]

  return (
    <section className="panel comparison-panel" aria-labelledby="comparison-title">
      <div className="panel-heading comparison-heading">
        <div>
          <p className="eyebrow">03 / Quote analysis</p>
          <h2 id="comparison-title">Supplier comparison</h2>
        </div>
        <span className="table-caption">GST-inclusive total cost</span>
      </div>

      <div className="table-scroll">
        <table className="comparison-table">
          <thead>
            <tr>
              <th scope="col">Supplier</th>
              <th scope="col">Unit rate</th>
              <th scope="col">Total cost</th>
              <th scope="col">GST</th>
              <th scope="col">Delivery</th>
              <th scope="col">Policy</th>
              <th scope="col">Risk / anomaly</th>
            </tr>
          </thead>
          <tbody>
            {supplierRows.map((row) => {
              const isRecommended = recommendedSupplier === row.id
              const policyStatus = row.policy ? row.policy.status : 'pending'
              const riskLevel = row.risk ? row.risk.risk_level : 'pending'

              return (
                <tr
                  className={isRecommended ? 'recommended-row' : ''}
                  key={row.id}
                >
                  <th scope="row">
                    <span className="supplier-name">{row.name}</span>
                    {isRecommended && (
                      <span className="recommendation-label">Recommended</span>
                    )}
                  </th>
                  <td>{formatCurrency(row.quote && row.quote.unit_rate)}</td>
                  <td>
                    <strong>
                      {formatCurrency(
                        row.policy
                          ? row.policy.total_with_gst
                          : row.quote && row.quote.quote_price,
                      )}
                    </strong>
                  </td>
                  <td>
                    <span>{formatCurrency(row.policy && row.policy.gst_amount)}</span>
                    {row.policy && (
                      <small className="table-subtext">
                        {displayValue(row.policy.gst_rate_percent)}%
                      </small>
                    )}
                  </td>
                  <td>
                    {row.quote
                      ? `${displayValue(row.quote.delivery_days)} days`
                      : '—'}
                  </td>
                  <td>
                    <span className={`status-pill status-${policyStatus}`}>
                      {policyStatus}
                    </span>
                  </td>
                  <td>
                    {row.risk ? (
                      <div className="risk-cell">
                        <span className={`risk-score risk-${riskLevel}`}>
                          {row.risk.risk_score}/100
                        </span>
                        <span className="anomaly-indicator">
                          {row.risk.price_anomaly ? 'Anomaly' : 'Within range'}
                        </span>
                      </div>
                    ) : (
                      <span className="muted-value">Pending</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="table-note">
        Risk scores compare each unit rate with the average supplier rate and flag
        quotes above budget or with a material total mismatch.
      </p>
    </section>
  )
}
