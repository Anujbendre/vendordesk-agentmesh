// Display the public manifest, current load result, and complete trace payloads.
export default function AgentMeshLogs({
  manifestState,
  trace,
  onReloadManifest,
}) {
  // Show the manifest's loading or error state before its agent cards.
  let manifestContent = (
    <p className="manifest-message">Loading the public agent manifest...</p>
  )

  if (manifestState.status === 'error') {
    manifestContent = (
      <div className="manifest-message manifest-error">
        <p>{manifestState.error}</p>
        <button className="secondary-button" type="button" onClick={onReloadManifest}>
          Reload manifest
        </button>
      </div>
    )
  } else if (manifestState.status === 'loaded') {
    manifestContent = (
      <div className="mesh-agent-grid">
        {manifestState.manifest.agents.map((agent) => (
          <details className="mesh-agent-card" key={agent.id}>
            <summary>
              <span className="mesh-agent-mark" aria-hidden="true">
                {agent.name.slice(0, 1)}
              </span>
              <span className="mesh-agent-title">
                <strong>{agent.name}</strong>
                <small>{agent.role}</small>
              </span>
              <span className="manifest-agent-status">Manifest loaded</span>
            </summary>
            <div className="mesh-agent-details">
              <p>{agent.description}</p>
              <div>
                <span>Endpoint</span>
                <code>{agent.endpoint}</code>
              </div>
              <div>
                <span>Input summary</span>
                <p>{agent.input_schema}</p>
              </div>
            </div>
          </details>
        ))}
      </div>
    )
  }

  return (
    <div className="agent-mesh-view">
      <section className="panel manifest-panel" aria-labelledby="manifest-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Public agent directory</p>
            <h2 id="manifest-title">Agent mesh</h2>
          </div>
          <a className="manifest-link" href="/agents.json" target="_blank">
            Open agents.json
          </a>
        </div>
        <p className="panel-description">
          The public manifest describes each procurement agent, its role, input,
          and backend endpoint.
        </p>
        {manifestContent}
      </section>

      <section className="panel raw-logs-panel" aria-labelledby="raw-logs-title">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Run payload history</p>
            <h2 id="raw-logs-title">Agent logs</h2>
          </div>
          <span className="step-count">{trace.length} events</span>
        </div>

        {trace.length === 0 ? (
          <p className="empty-copy">
            Step events and backend responses will be available after a run.
          </p>
        ) : (
          <div className="raw-log-list">
            {trace.map((event, index) => (
              <details className="raw-log-entry" key={`${event.step}-${index}`}>
                <summary>
                  <span className={`log-status-dot log-${event.status}`} />
                  <strong>{event.label || event.step}</strong>
                  <span className={`status-pill status-${event.status}`}>
                    {event.status}
                  </span>
                  <small>{`Event ${index + 1}`}</small>
                </summary>
                <pre>{JSON.stringify(event, null, 2)}</pre>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
