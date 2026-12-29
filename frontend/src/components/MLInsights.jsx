// Format supplier totals for AI/ML explanations.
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

// Turn the summary response source into a clear dashboard badge.
function getSummarySourceLabel(source) {
  if (source === 'llm') {
    return 'LLM Engine'
  }

  return 'Rule-Based Fallback'
}

// Explain one supplier's risk score and anomaly result in plain English.
function SupplierRiskCard({ name, quote, policy, risk, summarySource }) {
  const score = Math.max(0, Math.min(100, risk.risk_score))
  const riskLevel = risk.risk_level
  let anomalyLabel = 'Normal'
  let anomalyExplanation =
    'The quote is within the configured price and budget thresholds.'
  if (risk.price_anomaly) {
    anomalyLabel = 'Anomaly Detected'
    anomalyExplanation = risk.reasons.join(' ')
  }

  return (
    <article className={`insight-card risk-card risk-card-${riskLevel}`}>
      <div className="insight-card-heading">
        <div>
          <p className="eyebrow">Supplier risk profile</p>
          <h3>{name}</h3>
        </div>
        <span className={`risk-level-chip risk-chip-${riskLevel}`}>
          {riskLevel} risk
        </span>
      </div>

      <div className="risk-score-row">
        <strong>{score}<small>/100</small></strong>
        <span>Risk score</span>
      </div>

      <div
        className="risk-meter"
        role="meter"
        aria-label={`${name} risk score`}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={score}
      >
        <span
          className={`risk-meter-fill meter-${riskLevel}`}
          style={{ width: `${score}%` }}
        />
      </div>

      <div className={`anomaly-callout ${risk.price_anomaly ? 'is-anomaly' : ''}`}>
        <span className="anomaly-mark" aria-hidden="true">
          {risk.price_anomaly ? '!' : '✓'}
        </span>
        <div>
          <strong>{anomalyLabel}</strong>
          <p>{anomalyExplanation}</p>
        </div>
      </div>

      <dl className="insight-facts">
        <div>
          <dt>GST-inclusive total</dt>
          <dd>{formatCurrency(policy.total_with_gst)}</dd>
        </div>
        <div>
          <dt>Unit rate vs average</dt>
          <dd>{risk.average_rate_deviation_percent}% deviation</dd>
        </div>
        <div>
          <dt>Budget check</dt>
          <dd>{policy.status === 'pass' ? 'Pass' : 'Review'}</dd>
        </div>
      </dl>

      <div className="summary-engine-badge">
        <span className="engine-spark" aria-hidden="true">✦</span>
        Summary source: <strong>{getSummarySourceLabel(summarySource)}</strong>
      </div>
      <span className="insight-quote-total">
        Supplier quote: {formatCurrency(quote.quote_price)}
      </span>
    </article>
  )
}

// Compare the selected supplier with the alternative that did not win.
function WhyVendorWon({ result }) {
  const supplierKey = result.selected_supplier.replace('-', '_')
  let otherKey = 'supplier_a'
  let otherName = 'Supplier A'
  if (supplierKey === 'supplier_a') {
    otherKey = 'supplier_b'
    otherName = 'Supplier B'
  }

  const winnerDraft = result.purchase_order_draft
  const winnerPolicy = result.policy_result[supplierKey]
  const winnerRisk = result.risk_and_anomaly_scores[supplierKey]
  const otherPolicy = result.policy_result[otherKey]
  const otherRisk = result.risk_and_anomaly_scores[otherKey]
  const otherDraft = result.quotes[otherKey]

  // Explain whether policy compliance or the total price led the selection.
  let reason = `${winnerDraft.supplier} had the lower GST-inclusive total.`
  if (winnerPolicy.status === 'pass' && otherPolicy.status !== 'pass') {
    reason = `${winnerDraft.supplier} passed policy checks while ${otherName} needs review.`
  } else if (winnerPolicy.status !== 'pass' && otherPolicy.status !== 'pass') {
    reason = `${winnerDraft.supplier} had the lower total, though both quotes need review.`
  }

  return (
    <section className="why-won-card">
      <div className="why-won-title">
        <span className="why-won-icon" aria-hidden="true">↗</span>
        <div>
          <p className="eyebrow">Recommendation rationale</p>
          <h3>Why This Vendor Won</h3>
        </div>
      </div>
      <p className="why-won-reason">{reason}</p>
      <div className="winner-comparison-grid">
        <div>
          <span>GST-inclusive total</span>
          <strong>
            {formatCurrency(winnerPolicy.total_with_gst)}
            <small> vs {formatCurrency(otherPolicy.total_with_gst)}</small>
          </strong>
        </div>
        <div>
          <span>Delivery days</span>
          <strong>
            {winnerDraft.delivery_days}
            <small> vs {otherDraft.delivery_days}</small>
          </strong>
        </div>
        <div>
          <span>Policy compliance</span>
          <strong>
            {winnerPolicy.status}
            <small> vs {otherPolicy.status}</small>
          </strong>
        </div>
        <div>
          <span>ML risk score</span>
          <strong>
            {winnerRisk.risk_score}/100
            <small> vs {otherRisk.risk_score}/100</small>
          </strong>
        </div>
      </div>
    </section>
  )
}

// Present side-by-side, explainable risk cards and the winning comparison.
export default function MLInsights({ result }) {
  const suppliers = [
    {
      key: 'supplier_a',
      name: 'Supplier A',
    },
    {
      key: 'supplier_b',
      name: 'Supplier B',
    },
  ]

  return (
    <section className="ml-insights-section" aria-labelledby="ml-insights-title">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">Explainable evaluation</p>
          <h2 id="ml-insights-title">AI/ML Risk &amp; Anomaly Breakdown</h2>
        </div>
        <span className="ml-model-label">Price deviation · budget fit · quote consistency</span>
      </div>

      <div className="ml-method-card">
        <div className="ml-method-heading">
          <span className="ml-method-icon" aria-hidden="true">ML</span>
          <div>
            <strong>How the engine evaluates quote risk</strong>
            <p>
              Risk is a transparent 0–100 score. The rate baseline for this
              run is {formatCurrency(result.ml_evaluation.average_rate)} per unit.
            </p>
          </div>
        </div>
        <div className="ml-method-rules">
          <div>
            <span>Rate variance</span>
            <strong>1.5× deviation, up to 60 points</strong>
            <small>A 20% or greater rate difference is flagged as an anomaly.</small>
          </div>
          <div>
            <span>Budget overrun</span>
            <strong>+40 risk points</strong>
            <small>Any quote total above the request budget is flagged.</small>
          </div>
          <div>
            <span>Total mismatch</span>
            <strong>+20 risk points</strong>
            <small>Flags totals over 5% away from unit rate × quantity.</small>
          </div>
        </div>
        <p className="ml-summary-note">
          The ML risk score is calculated from quote data. An optional LLM is
          used only for the PO summary; without a key, the rule-based summary
          keeps the demo working.
        </p>
      </div>

      <div className="risk-card-grid">
        {suppliers.map((supplier) => (
          <SupplierRiskCard
            key={supplier.key}
            name={supplier.name}
            quote={result.quotes[supplier.key]}
            policy={result.policy_result[supplier.key]}
            risk={result.risk_and_anomaly_scores[supplier.key]}
            summarySource={result.summary_source}
          />
        ))}
      </div>

      <WhyVendorWon result={result} />
    </section>
  )
}
