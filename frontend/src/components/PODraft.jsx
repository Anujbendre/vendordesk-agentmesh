// Format the selected purchase order costs in Indian Rupees.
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

// Show the recommended vendor, cost breakdown, and approval readiness.
export default function PODraft({
  requirement,
  quotes,
  policyResults,
  recommendedSupplier,
  summary,
  summarySource,
  approvalStatus,
  onApprovalAction,
}) {
  // Wait for quote results before displaying a purchase order draft.
  if (!recommendedSupplier) {
    return (
      <section className="panel po-panel po-empty" aria-labelledby="po-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">04 / Purchase order</p>
            <h2 id="po-title">PO draft</h2>
          </div>
          <span className="draft-badge">Draft</span>
        </div>
        <p className="empty-copy">
          Run the procurement workflow to prepare a vendor recommendation and
          cost breakdown.
        </p>
      </section>
    )
  }

  // Resolve the selected quote and its policy calculation for the draft.
  let supplierName = 'Supplier A'
  let quote = quotes.supplier_a
  let policy = policyResults.supplier_a
  if (recommendedSupplier === 'supplier-b') {
    supplierName = 'Supplier B'
    quote = quotes.supplier_b
    policy = policyResults.supplier_b
  }

  // Give every approval action a clear label and corresponding visual state.
  let approvalText = 'Review required'
  let approvalClass = 'approval-warning'
  if (approvalStatus === 'pending_approval') {
    approvalText = 'Policy checks passed · pending approval'
    approvalClass = 'approval-ready'
  } else if (approvalStatus === 'approved') {
    approvalText = 'Approved in this dashboard'
    approvalClass = 'approval-approved'
  } else if (approvalStatus === 'rejected') {
    approvalText = 'Draft rejected'
    approvalClass = 'approval-rejected'
  } else if (approvalStatus === 'revision_requested') {
    approvalText = 'Revision requested'
    approvalClass = 'approval-revision'
  }

  // Use the source returned by the backend to label the generated summary.
  let summaryLabel = 'Rule-based summary'
  if (summarySource === 'llm') {
    summaryLabel = 'LLM-generated summary'
  }

  return (
    <section className="panel po-panel" aria-labelledby="po-title">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">04 / Purchase order</p>
          <h2 id="po-title">PO draft</h2>
        </div>
        <span className="draft-badge">Draft · not placed</span>
      </div>

      <div className="po-vendor-card">
        <div>
          <span className="po-label">Recommended vendor</span>
          <h3>{supplierName}</h3>
          <p>
            {requirement.quantity} × {requirement.item}
          </p>
        </div>
        <span className="vendor-initials" aria-hidden="true">
          {supplierName.slice(-1)}
        </span>
      </div>

      <div className="cost-breakdown">
        <div>
          <span>Unit rate</span>
          <strong>{formatCurrency(quote.unit_rate)}</strong>
        </div>
        <div>
          <span>Subtotal · {requirement.quantity} units</span>
          <strong>{formatCurrency(quote.quote_price)}</strong>
        </div>
        <div>
          <span>GST · {policy.gst_rate_percent}%</span>
          <strong>{formatCurrency(policy.gst_amount)}</strong>
        </div>
        <div className="cost-total">
          <span>Final cost</span>
          <strong>{formatCurrency(policy.total_with_gst)}</strong>
        </div>
      </div>

      <div className={`approval-state ${approvalClass}`}>
        <span className="approval-mark" aria-hidden="true">
          {approvalStatus === 'approved' ? '✓' : '!'}
        </span>
        <div>
          <strong>{approvalText}</strong>
          <p>
            {policy.reasons && policy.reasons.join(' ')}
          </p>
        </div>
      </div>

      <div className="po-actions" role="group" aria-label="Purchase order approval actions">
        <button
          className={`po-action-approve ${approvalStatus === 'approved' ? 'is-selected' : ''}`}
          type="button"
          onClick={() => onApprovalAction('approved')}
        >
          Approve
        </button>
        <button
          className={`po-action-reject ${approvalStatus === 'rejected' ? 'is-selected' : ''}`}
          type="button"
          onClick={() => onApprovalAction('rejected')}
        >
          Reject
        </button>
        <button
          className={`po-action-revise ${approvalStatus === 'revision_requested' ? 'is-selected' : ''}`}
          type="button"
          onClick={() => onApprovalAction('revision_requested')}
        >
          Request revision
        </button>
      </div>

      <div className="po-summary">
        <div className="summary-heading">
          <span className="po-label">Order summary</span>
          <span className="summary-source">{summaryLabel}</span>
        </div>
        <p>{summary || 'The purchase order summary will appear here.'}</p>
      </div>
    </section>
  )
}
