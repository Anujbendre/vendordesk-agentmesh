import { useState } from 'react'

// Show the four agent stages that produce the procurement recommendation.
const AGENT_STEPS = [
  { id: 'supplier-a', name: 'Supplier A Agent', detail: 'Quote and availability' },
  { id: 'supplier-b', name: 'Supplier B Agent', detail: 'Competing quote' },
  { id: 'policy-check', name: 'GST/Budget Policy Agent', detail: 'Budget, GST, and deadline' },
  { id: 'ml-evaluate', name: 'ML Engine', detail: 'Risk score and PO summary' },
]

// Render trace details in a compact form that can be expanded.
function TraceOutput({ event }) {
  if (!event || event.status === 'pending') {
    return <p className="trace-message">Waiting for the previous step.</p>
  }

  if (event.status === 'running') {
    return <p className="trace-message">Working on this step now.</p>
  }

  if (event.status === 'error') {
    let message = 'This step could not be completed.'
    if (event.details && typeof event.details.message === 'string') {
      message = event.details.message
    }
    return <p className="trace-error">{message}</p>
  }

  if (!event.details) {
    return <p className="trace-message">Step completed.</p>
  }

  // Keep the response available for reviewers without crowding the trace.
  const output = JSON.stringify(event.details, null, 2)
  return (
    <details className="trace-output">
      <summary>View step output</summary>
      <pre>{output}</pre>
    </details>
  )
}

// Display each agent's current status and its available response details.
export default function AgentTrace({ trace }) {
  // Keep the latest status for each agent while retaining every raw event elsewhere.
  const eventsByStep = {}
  for (const event of trace) {
    eventsByStep[event.step] = event
  }
  const [expandedStep, setExpandedStep] = useState('supplier-a')

  return (
    <section className="panel trace-panel" aria-labelledby="trace-title">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">02 / Live orchestration</p>
          <h2 id="trace-title">Agent trace</h2>
        </div>
        <span className="trace-live-label">
          <span className="live-dot" aria-hidden="true" />
          Live
        </span>
      </div>

      <ol className="trace-list">
        {AGENT_STEPS.map((step, index) => {
          const event = eventsByStep[step.id]
          let status = 'pending'
          if (event) {
            status = event.status
          }
          const isExpanded = expandedStep === step.id

          return (
            <li
              className={`trace-step trace-${status} ${isExpanded ? 'is-expanded' : ''}`}
              key={step.id}
            >
              <button
                className="trace-step-toggle"
                type="button"
                aria-expanded={isExpanded}
                aria-controls={`trace-output-${step.id}`}
                onClick={() => {
                  if (isExpanded) {
                    setExpandedStep('')
                  } else {
                    setExpandedStep(step.id)
                  }
                }}
              >
                <span className="trace-index">{`0${index + 1}`}</span>
                <span className="trace-step-content">
                  <span className="trace-step-heading">
                    <span className="trace-step-title">
                      <strong>{step.name}</strong>
                      <small>{step.detail}</small>
                    </span>
                    <span className={`status-pill status-${status}`}>{status}</span>
                  </span>
                </span>
                <span className="trace-chevron" aria-hidden="true">
                  {isExpanded ? '−' : '+'}
                </span>
              </button>
              {isExpanded && (
                <div
                  className="trace-expanded-output"
                  id={`trace-output-${step.id}`}
                >
                  <TraceOutput event={event} />
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
