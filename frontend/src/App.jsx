import { useEffect, useState } from 'react'
import AgentMeshLogs from './components/AgentMeshLogs.jsx'
import AgentTrace from './components/AgentTrace.jsx'
import ComparisonTable from './components/ComparisonTable.jsx'
import DashboardNav from './components/DashboardNav.jsx'
import MLInsights from './components/MLInsights.jsx'
import PODraft from './components/PODraft.jsx'
import QuickKpis from './components/QuickKpis.jsx'
import RequirementForm from './components/RequirementForm.jsx'
import { runAgentWorkflow } from './runtime/agentRunner.js'
import {
  getAgentManifest,
  saveAgentLogs,
  saveFinalRequest,
  savePurchaseOrderDraft,
} from './services/api.js'
import './App.css'

// Keep the initial form values in App so they persist while switching views.
const DEFAULT_FORM_VALUES = {
  item: 'Office supply units',
  quantity: '24',
  budget: '4000',
  deadlineDays: '5',
  gstRate: '18',
  llmApiKey: '',
}

// Provide procurement presets that make a short product demo easy to run.
const DEMO_PRESETS = [
  {
    id: 'office-supplies',
    name: 'Office Supplies',
    values: {
      item: 'Office supply units',
      quantity: '24',
      budget: '4000',
      deadlineDays: '5',
      gstRate: '18',
      llmApiKey: '',
    },
  },
  {
    id: 'laptops',
    name: 'Laptops',
    values: {
      item: 'Business laptops',
      quantity: '15',
      budget: '2250',
      deadlineDays: '4',
      gstRate: '18',
      llmApiKey: '',
    },
  },
  {
    id: 'packaging',
    name: 'Packaging',
    values: {
      item: 'Packaging material',
      quantity: '60',
      budget: '7600',
      deadlineDays: '3',
      gstRate: '12',
      llmApiKey: '',
    },
  },
]

// Set the page title and supporting copy for the selected dashboard view.
const VIEW_CONTENT = {
  run: {
    eyebrow: 'B2B procurement automation',
    title: 'Run Procurement',
    description: 'Describe a need, then follow each agent as it evaluates the request.',
  },
  analysis: {
    eyebrow: 'Quote comparison and explainability',
    title: 'Quote & AI/ML Analysis',
    description: 'Compare supplier costs and see the signals behind each risk score.',
  },
  'purchase-order': {
    eyebrow: 'Review and decision',
    title: 'PO Draft & Approval',
    description: 'Review the recommended vendor, final cost, and approval state.',
  },
  agents: {
    eyebrow: 'Open agent directory and run history',
    title: 'Agent Mesh & Logs',
    description: 'Explore the public manifest and inspect every workflow payload.',
  },
}

// Fetch and validate the manifest before showing the Agent Mesh view.
async function loadManifest() {
  const manifest = await getAgentManifest()
  if (!manifest || !Array.isArray(manifest.agents)) {
    throw new Error('The public agent manifest is missing its agents list.')
  }

  return manifest
}

// Save one record and return a visible result without stopping other saves.
async function saveRecord(label, saveFunction, record) {
  try {
    const result = await saveFunction(record)
    if (result.saved) {
      return {
        label,
        saved: true,
        message: 'Saved to MongoDB.',
      }
    }

    return {
      label,
      saved: false,
      message: result.message,
    }
  } catch (error) {
    let message = 'MongoDB could not save this record.'
    if (error instanceof Error) {
      message = error.message
    }

    return {
      label,
      saved: false,
      message,
    }
  }
}

// Present the multi-view VendorDesk procurement dashboard.
function App() {
  // Keep the request and all workflow results while the user changes views.
  const [formValues, setFormValues] = useState(DEFAULT_FORM_VALUES)
  const [activeView, setActiveView] = useState('run')
  const [isRunning, setIsRunning] = useState(false)
  const [trace, setTrace] = useState([])
  const [workflowResult, setWorkflowResult] = useState(null)
  const [submittedRequirement, setSubmittedRequirement] = useState(null)
  const [approvalStatus, setApprovalStatus] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')

  // Track MongoDB writes separately from the procurement evaluation status.
  const [saveStatus, setSaveStatus] = useState({
    status: 'idle',
    message: '',
    records: [],
  })

  // Track the manifest load state for the Agent Mesh view.
  const [manifestState, setManifestState] = useState({
    status: 'loading',
    manifest: null,
    error: '',
  })

  // Keep the preset menu and its confirmation message interactive.
  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState(false)
  const [presetNotice, setPresetNotice] = useState('')

  // Load the public agent manifest when the dashboard first opens.
  useEffect(() => {
    let isMounted = true

    async function readManifest() {
      try {
        const manifest = await loadManifest()
        if (isMounted) {
          setManifestState({
            status: 'loaded',
            manifest,
            error: '',
          })
        }
      } catch (error) {
        if (isMounted) {
          let message = 'The public agent manifest could not be loaded.'
          if (error instanceof Error) {
            message = error.message
          }
          setManifestState({
            status: 'error',
            manifest: null,
            error: message,
          })
        }
      }
    }

    readManifest()

    return () => {
      isMounted = false
    }
  }, [])

  // Allow the user to retry loading the public manifest from its view.
  async function handleReloadManifest() {
    setManifestState({
      status: 'loading',
      manifest: null,
      error: '',
    })

    try {
      const manifest = await loadManifest()
      setManifestState({
        status: 'loaded',
        manifest,
        error: '',
      })
    } catch (error) {
      let message = 'The public agent manifest could not be loaded.'
      if (error instanceof Error) {
        message = error.message
      }
      setManifestState({
        status: 'error',
        manifest: null,
        error: message,
      })
    }
  }

  // Start the sequential workflow and retain every trace event for saving.
  async function handleRequirementSubmit(requirement, llmApiKey) {
    setIsRunning(true)
    setTrace([])
    setWorkflowResult(null)
    setSubmittedRequirement(requirement)
    setApprovalStatus(null)
    setErrorMessage('')
    setPresetNotice('')
    setSaveStatus({
      status: 'idle',
      message: '',
      records: [],
    })

    // Keep the complete sequence so the Agent Logs view can inspect every event.
    const completedTrace = []

    try {
      const result = await runAgentWorkflow(
        requirement,
        (traceEvent) => {
          completedTrace.push(traceEvent)
          setTrace([...completedTrace])
        },
        llmApiKey,
      )

      // Display the quotes, policy results, and generated PO draft.
      setWorkflowResult(result)
      setApprovalStatus(result.purchase_order_draft.approval_status)

      // Show that all three records are being saved after the workflow completes.
      setSaveStatus({
        status: 'saving',
        message: 'Saving the request, agent logs, and PO draft to MongoDB...',
        records: [],
      })

      // Save each record independently so one failure does not block the others.
      const saveResults = await Promise.all([
        saveRecord('Request', saveFinalRequest, requirement),
        saveRecord('Agent logs', saveAgentLogs, completedTrace),
        saveRecord(
          'PO draft',
          savePurchaseOrderDraft,
          result.purchase_order_draft,
        ),
      ])

      // Summarize whether every record, some records, or no records were saved.
      const savedCount = saveResults.filter((record) => record.saved).length
      let saveState = 'saved'
      let saveMessage = 'The request, agent logs, and PO draft were saved to MongoDB.'
      if (savedCount === 0) {
        saveState = 'error'
        saveMessage = 'The workflow completed, but MongoDB did not save any records.'
      } else if (savedCount < saveResults.length) {
        saveState = 'partial'
        saveMessage = 'The workflow completed, but some records were not saved.'
      }

      setSaveStatus({
        status: saveState,
        message: saveMessage,
        records: saveResults,
      })
    } catch (error) {
      // Keep workflow errors visible without hiding the trace already collected.
      if (error instanceof Error) {
        setErrorMessage(error.message)
      } else {
        setErrorMessage('The procurement workflow could not be completed.')
      }
    } finally {
      setIsRunning(false)
    }
  }

  // Update the visible PO status when a reviewer chooses an action.
  function handleApprovalAction(nextStatus) {
    setApprovalStatus(nextStatus)
    setWorkflowResult((currentResult) => {
      if (!currentResult) {
        return currentResult
      }

      return {
        ...currentResult,
        purchase_order_draft: {
          ...currentResult.purchase_order_draft,
          approval_status: nextStatus,
        },
      }
    })
  }

  // Load a preset into the controlled form and return to the workflow view.
  function handlePresetSelect(preset) {
    setFormValues({ ...preset.values })
    setActiveView('run')
    setPresetNotice(`${preset.name} demo preset loaded.`)
    setIsPresetMenuOpen(false)
  }

  // Map persistence state to the concise top-bar status badge.
  let saveBadgeText = 'Not saved'
  let saveBadgeClass = 'save-badge-idle'
  if (saveStatus.status === 'saving') {
    saveBadgeText = 'Saving'
    saveBadgeClass = 'save-badge-saving'
  } else if (saveStatus.status === 'saved') {
    saveBadgeText = 'Saved'
    saveBadgeClass = 'save-badge-saved'
  } else if (saveStatus.status !== 'idle') {
    saveBadgeText = 'Error'
    saveBadgeClass = 'save-badge-error'
  }

  // Select the copy displayed above the active dashboard view.
  const viewContent = VIEW_CONTENT[activeView]

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand-lockup" href="/" aria-label="VendorDesk AgentMesh home">
          <span className="brand-mark" aria-hidden="true">V</span>
          <span className="brand-name">
            VendorDesk
            <small>AGENTMESH</small>
          </span>
        </a>

        <div className="topbar-actions">
          <div
            className={`mongo-save-badge ${saveBadgeClass}`}
            aria-live="polite"
            role="status"
          >
            <span className="mongo-save-dot" aria-hidden="true" />
            <span className="mongo-save-copy">
              <small>MongoDB</small>
              <strong>{saveBadgeText}</strong>
            </span>
          </div>

          <div className="preset-menu-wrap">
            <button
              className="preset-trigger"
              type="button"
              aria-expanded={isPresetMenuOpen}
              onClick={() => setIsPresetMenuOpen(!isPresetMenuOpen)}
            >
              <span className="preset-trigger-icon" aria-hidden="true">+</span>
              Load Demo Preset
              <span className="preset-trigger-chevron" aria-hidden="true">⌄</span>
            </button>
            {isPresetMenuOpen && (
              <div className="preset-menu" role="menu">
                <p>Choose a procurement scenario</p>
                {DEMO_PRESETS.map((preset) => (
                  <button
                    className="preset-option"
                    type="button"
                    role="menuitem"
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset)}
                  >
                    <span>{preset.name}</span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <DashboardNav
        activeView={activeView}
        onSelect={(view) => setActiveView(view)}
      />

      <main className="page-content">
        <section className="view-intro">
          <div>
            <p className="eyebrow">{viewContent.eyebrow}</p>
            <h1>{viewContent.title}</h1>
            <p>{viewContent.description}</p>
          </div>
          {isRunning && (
            <div className="workflow-running-indicator">
              <span className="live-dot" aria-hidden="true" />
              Workflow running
            </div>
          )}
        </section>

        {presetNotice && (
          <div className="preset-notice" role="status">
            {presetNotice}
          </div>
        )}

        {errorMessage && (
          <div className="error-banner" role="alert">
            <span className="error-icon" aria-hidden="true">!</span>
            <div>
              <strong>Workflow paused</strong>
              <p>{errorMessage}</p>
            </div>
          </div>
        )}

        {saveStatus.status !== 'idle' && (
          <section
            className={`save-banner save-${saveStatus.status}`}
            aria-live="polite"
            role="status"
          >
            <div className="save-banner-heading">
              <strong>{saveStatus.message}</strong>
              {saveStatus.records.length > 0 && (
                <ul>
                  {saveStatus.records.map((record) => (
                    <li key={record.label}>
                      <span>{record.label}</span>
                      <span className={record.saved ? 'record-saved' : 'record-failed'}>
                        {record.saved ? 'Saved' : record.message}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {activeView === 'run' && (
          <section className="view-content run-view">
            {workflowResult && (
              <QuickKpis
                result={workflowResult}
                onNavigate={setActiveView}
              />
            )}
            <div className="run-layout">
              <aside className="run-form-column">
                <RequirementForm
                  values={formValues}
                  onChange={setFormValues}
                  onSubmit={handleRequirementSubmit}
                  isRunning={isRunning}
                />
                <div className="note-card">
                  <span className="note-icon" aria-hidden="true">i</span>
                  <p>
                    Quote values are illustrative demo rates. Each quote is
                    checked against your budget, delivery deadline, and GST.
                  </p>
                </div>
              </aside>
              <AgentTrace trace={trace} />
            </div>
          </section>
        )}

        {activeView === 'analysis' && (
          <section className="view-content analysis-view">
            {workflowResult ? (
              <>
                <ComparisonTable
                  quotes={workflowResult.quotes}
                  policyResults={workflowResult.policy_result}
                  mlEvaluation={workflowResult.ml_evaluation}
                  recommendedSupplier={workflowResult.selected_supplier}
                />
                <MLInsights result={workflowResult} />
              </>
            ) : (
              <div className="view-empty-state">
                <span className="empty-state-number">02</span>
                <h2>Run a procurement request to see quote analysis.</h2>
                <p>
                  Supplier rates, GST-inclusive totals, policy checks, and
                  explainable ML scores will appear here.
                </p>
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => setActiveView('run')}
                >
                  Go to Run Procurement
                </button>
              </div>
            )}
          </section>
        )}

        {activeView === 'purchase-order' && (
          <section className="view-content purchase-order-view">
            {workflowResult && submittedRequirement ? (
              <PODraft
                requirement={submittedRequirement}
                quotes={workflowResult.quotes}
                policyResults={workflowResult.policy_result}
                recommendedSupplier={workflowResult.selected_supplier}
                summary={workflowResult.po_summary}
                summarySource={workflowResult.summary_source}
                approvalStatus={approvalStatus}
                onApprovalAction={handleApprovalAction}
              />
            ) : (
              <div className="view-empty-state">
                <span className="empty-state-number">03</span>
                <h2>Your purchase order draft will appear here.</h2>
                <p>
                  Run the supplier and policy workflow to create a costed PO
                  draft with an approval status.
                </p>
                <button
                  className="primary-button"
                  type="button"
                  onClick={() => setActiveView('run')}
                >
                  Start a procurement run
                </button>
              </div>
            )}
          </section>
        )}

        {activeView === 'agents' && (
          <section className="view-content agents-view">
            <AgentMeshLogs
              manifestState={manifestState}
              trace={trace}
              onReloadManifest={handleReloadManifest}
            />
          </section>
        )}
      </main>

      <footer className="page-footer">
        <span>VendorDesk AgentMesh</span>
        <span>Procurement decisions, made clearer.</span>
      </footer>
    </div>
  )
}

export default App
