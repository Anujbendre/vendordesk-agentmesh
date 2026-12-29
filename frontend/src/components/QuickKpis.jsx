// Format GST-inclusive totals for the run summary cards.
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

// Show quick clickable highlights after procurement evaluation completes.
export default function QuickKpis({ result, onNavigate }) {
  // Read the recommended order and associated policy and ML results.
  const supplierKey = result.selected_supplier.replace('-', '_')
  const draft = result.purchase_order_draft
  const risk = result.risk_and_anomaly_scores[supplierKey]

  // Build KPI cards that link to the view with more detail.
  const metrics = [
    {
      label: 'Quotes compared',
      value: '02',
      detail: 'Supplier A + Supplier B',
      view: 'analysis',
    },
    {
      label: 'Recommended total',
      value: formatCurrency(draft.total_with_gst),
      detail: `${draft.supplier} · including GST`,
      view: 'purchase-order',
    },
    {
      label: 'Policy status',
      value: draft.policy_status === 'pass' ? 'Pass' : 'Review',
      detail: `${draft.gst_rate_percent}% GST · ${draft.delivery_days} day delivery`,
      view: 'purchase-order',
    },
    {
      label: 'ML risk score',
      value: `${risk.risk_score}/100`,
      detail: `${risk.risk_level} risk · ${risk.price_anomaly ? 'anomaly flagged' : 'within range'}`,
      view: 'analysis',
    },
  ]

  return (
    <section className="kpi-grid" aria-label="Procurement result highlights">
      {metrics.map((metric, index) => (
        <button
          className="kpi-card"
          type="button"
          key={metric.label}
          onClick={() => onNavigate(metric.view)}
        >
          <span className="kpi-card-top">
            <span className="kpi-label">{metric.label}</span>
            <span className="kpi-number">{`0${index + 1}`}</span>
          </span>
          <strong>{metric.value}</strong>
          <span className="kpi-detail">{metric.detail}</span>
        </button>
      ))}
    </section>
  )
}
