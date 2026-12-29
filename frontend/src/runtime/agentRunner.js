import {
  evaluateProcurement,
  postBackendRequest,
} from '../services/api.js'

// Load the public agent definitions from the Vite public directory.
const MANIFEST_URL = '/agents.json'

// Describe each workflow step so the UI can show its live status.
const WORKFLOW_STEPS = [
  { id: 'validate-requirement', label: 'Validate procurement requirement' },
  { id: 'load-manifest', label: 'Load public agent manifest' },
  { id: 'supplier-a', label: 'Request Supplier A quote' },
  { id: 'supplier-b', label: 'Request Supplier B quote' },
  { id: 'policy-check', label: 'Check budget, deadline, and GST' },
  { id: 'select-supplier', label: 'Recommend a supplier' },
  { id: 'ml-evaluate', label: 'Evaluate quote risk and create PO summary' },
]

// Send a trace update only when a callback function was supplied.
function emitTrace(onStep, step, status, details) {
  if (typeof onStep !== 'function') {
    return
  }

  // Give the UI the step identifier, display name, status, and optional result.
  const stepDefinition = WORKFLOW_STEPS.find((item) => item.id === step)
  const traceEvent = {
    step,
    label: stepDefinition.label,
    status,
  }

  if (details !== undefined) {
    traceEvent.details = details
  }

  onStep(traceEvent)
}

// Run a workflow operation while reporting its running, completed, or error state.
async function runStep(step, onStep, operation) {
  emitTrace(onStep, step, 'running')

  try {
    const result = await operation()
    emitTrace(onStep, step, 'completed', result)
    return result
  } catch (error) {
    let message = 'The workflow step failed.'
    if (error instanceof Error) {
      message = error.message
    }

    emitTrace(onStep, step, 'error', { message })
    throw error
  }
}

// Read a JSON response and provide a useful error when the backend rejects it.
async function readJsonResponse(response) {
  let responseData

  // Read response text before parsing so network-read errors remain visible.
  const responseText = await response.text()

  // Parse JSON explicitly so malformed backend responses have a clear message.
  try {
    responseData = JSON.parse(responseText)
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('The server returned a response that was not valid JSON.')
    }
    throw error
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`
    if (
      responseData !== null
      && typeof responseData === 'object'
      && typeof responseData.error === 'string'
    ) {
      message = responseData.error
    }
    throw new Error(message)
  }

  return responseData
}

// Ensure each requested agent exists in the public manifest.
function findManifestAgent(manifest, agentId) {
  if (!manifest || !Array.isArray(manifest.agents)) {
    throw new Error('The public agent manifest does not contain an agents list.')
  }

  const agent = manifest.agents.find((entry) => {
    return entry.id === agentId
  })
  if (!agent || typeof agent.endpoint !== 'string') {
    throw new Error(`The public agent manifest is missing ${agentId}.`)
  }

  if (!agent.endpoint.startsWith('/api/agents/')) {
    throw new Error(`The ${agentId} endpoint is not under /api/agents/.`)
  }

  return agent
}

// Validate the values required by the supplier, policy, and ML endpoints.
function validateRequirement(requirement, llmApiKey) {
  if (
    requirement === null
    || typeof requirement !== 'object'
    || Array.isArray(requirement)
  ) {
    throw new Error('The procurement requirement must be an object.')
  }

  if (typeof requirement.item !== 'string' || requirement.item.trim() === '') {
    throw new Error('The requirement must include a non-empty item.')
  }

  if (!Number.isInteger(requirement.quantity) || requirement.quantity <= 0) {
    throw new Error('The requirement quantity must be a positive integer.')
  }

  if (!Number.isFinite(requirement.budget) || requirement.budget <= 0) {
    throw new Error('The requirement budget must be a positive number.')
  }

  if (
    !Number.isInteger(requirement.deadline_days)
    || requirement.deadline_days <= 0
  ) {
    throw new Error('The requirement deadline_days must be a positive integer.')
  }

  if (
    !Number.isFinite(requirement.gst_rate_percent)
    || requirement.gst_rate_percent < 0
    || requirement.gst_rate_percent > 100
  ) {
    throw new Error('The requirement gst_rate_percent must be between 0 and 100.')
  }

  if (
    requirement.average_rate !== undefined
    && (!Number.isFinite(requirement.average_rate) || requirement.average_rate <= 0)
  ) {
    throw new Error('The requirement average_rate must be a positive number.')
  }

  if (llmApiKey !== undefined && llmApiKey !== null && typeof llmApiKey !== 'string') {
    throw new Error('The optional LLM API key must be a string.')
  }

  if (
    requirement.selected_supplier !== undefined
    && requirement.selected_supplier !== 'supplier-a'
    && requirement.selected_supplier !== 'supplier-b'
  ) {
    throw new Error('selected_supplier must be supplier-a or supplier-b.')
  }

  return true
}

// Compare the GST-inclusive totals after considering policy status.
function getPolicyTotal(policyResult, quote) {
  if (
    policyResult
    && Number.isFinite(policyResult.total_with_gst)
  ) {
    return policyResult.total_with_gst
  }

  return quote.quote_price
}

// Use an explicit supplier choice or prefer a passing lower-total quote.
function chooseSupplier(requirement, supplierAQuote, supplierBQuote, policyResults) {
  if (requirement.selected_supplier === 'supplier-a') {
    return 'supplier-a'
  }

  if (requirement.selected_supplier === 'supplier-b') {
    return 'supplier-b'
  }

  const supplierAPasses = policyResults.supplier_a.status === 'pass'
  const supplierBPasses = policyResults.supplier_b.status === 'pass'
  if (supplierAPasses && !supplierBPasses) {
    return 'supplier-a'
  }
  if (supplierBPasses && !supplierAPasses) {
    return 'supplier-b'
  }

  const supplierATotal = getPolicyTotal(
    policyResults.supplier_a,
    supplierAQuote,
  )
  const supplierBTotal = getPolicyTotal(
    policyResults.supplier_b,
    supplierBQuote,
  )
  if (supplierATotal <= supplierBTotal) {
    return 'supplier-a'
  }

  return 'supplier-b'
}

// Run both supplier agents, policy review, and ML evaluation in sequence.
/**
 * @param {Object} requirement - Procurement fields including item, quantity,
 * budget, deadline_days, gst_rate_percent, and average_rate.
 * @param {Function} onStep - Receives pending, running, completed, and error events.
 * @param {string} [llmApiKey] - Optional key for the backend PO summary request.
 * @returns {Promise<Object>} The combined quotes, policy, risk, and summary results.
 */
export async function runAgentWorkflow(requirement, onStep, llmApiKey) {
  // Require a callback so every workflow stage can report its current status.
  if (typeof onStep !== 'function') {
    throw new Error('An onStep callback function is required.')
  }

  // Tell the UI every workflow step is waiting before any network request starts.
  for (const step of WORKFLOW_STEPS) {
    emitTrace(onStep, step.id, 'pending')
  }

  // Validate request fields before sending the requirement to the backend.
  await runStep('validate-requirement', onStep, async () => {
    return validateRequirement(requirement, llmApiKey)
  })

  // Load the public manifest that defines supplier and policy agent endpoints.
  const manifestAgents = await runStep('load-manifest', onStep, async () => {
    const response = await fetch(MANIFEST_URL)
    const manifest = await readJsonResponse(response)

    // Confirm the manifest includes all agents required by this workflow.
    return {
      supplierA: findManifestAgent(manifest, 'supplier-a'),
      supplierB: findManifestAgent(manifest, 'supplier-b'),
      policy: findManifestAgent(manifest, 'policy-check'),
    }
  })

  // Keep the manifest endpoints available for their matching workflow steps.
  const supplierAAgent = manifestAgents.supplierA
  const supplierBAgent = manifestAgents.supplierB
  const policyAgent = manifestAgents.policy

  // Send the procurement requirement to Supplier A and wait for its quote.
  const supplierAQuote = await runStep('supplier-a', onStep, async () => {
    const quote = await postBackendRequest(
      supplierAAgent.endpoint,
      requirement,
    )
    if (quote === null || typeof quote !== 'object') {
      throw new Error('Supplier A returned an invalid quote.')
    }
    return quote
  })

  // Send the procurement requirement to Supplier B after Supplier A completes.
  const supplierBQuote = await runStep('supplier-b', onStep, async () => {
    const quote = await postBackendRequest(
      supplierBAgent.endpoint,
      requirement,
    )
    if (quote === null || typeof quote !== 'object') {
      throw new Error('Supplier B returned an invalid quote.')
    }
    return quote
  })

  // Run GST, budget, and delivery checks for both supplier quotes.
  const policyResults = await runStep('policy-check', onStep, async () => {
    const supplierAPolicyRequest = {
      quote_price: supplierAQuote.quote_price,
      budget: requirement.budget,
      deadline_days: requirement.deadline_days,
      delivery_days: supplierAQuote.delivery_days,
      gst_rate_percent: requirement.gst_rate_percent,
    }
    const supplierAPolicy = await postBackendRequest(
      policyAgent.endpoint,
      supplierAPolicyRequest,
    )

    const supplierBPolicyRequest = {
      quote_price: supplierBQuote.quote_price,
      budget: requirement.budget,
      deadline_days: requirement.deadline_days,
      delivery_days: supplierBQuote.delivery_days,
      gst_rate_percent: requirement.gst_rate_percent,
    }
    const supplierBPolicy = await postBackendRequest(
      policyAgent.endpoint,
      supplierBPolicyRequest,
    )

    return {
      supplier_a: supplierAPolicy,
      supplier_b: supplierBPolicy,
    }
  })

  // Choose an explicit selection or recommend a passing quote with lower cost.
  const selectedSupplier = await runStep(
    'select-supplier',
    onStep,
    async () => {
      return chooseSupplier(
        requirement,
        supplierAQuote,
        supplierBQuote,
        policyResults,
      )
    },
  )

  // Build the quote comparison request expected by the ML evaluation endpoint.
  let averageRate = requirement.average_rate
  if (averageRate === undefined) {
    averageRate = (supplierAQuote.unit_rate + supplierBQuote.unit_rate) / 2
  }

  const mlRequest = {
    item: requirement.item,
    quantity: requirement.quantity,
    budget: requirement.budget,
    average_rate: averageRate,
    supplier_a: supplierAQuote,
    supplier_b: supplierBQuote,
  }

  if (typeof llmApiKey === 'string' && llmApiKey.trim() !== '') {
    mlRequest.llm_api_key = llmApiKey
  }

  // Evaluate both supplier quotes and request a PO summary as the final step.
  const mlResponse = await runStep('ml-evaluate', onStep, async () => {
    const result = await evaluateProcurement(mlRequest)
    if (
      result === null
      || typeof result !== 'object'
      || !result.evaluation
      || !result.evaluation.suppliers
    ) {
      throw new Error('The ML endpoint response did not contain supplier evaluations.')
    }
    return result
  })

  // Select the evaluated quote and policy result for the purchase order draft.
  let selectedQuote = supplierAQuote
  let selectedPolicy = policyResults.supplier_a
  let selectedSupplierName = 'Supplier A'
  let selectedRiskKey = 'supplier_a'
  if (selectedSupplier === 'supplier-b') {
    selectedQuote = supplierBQuote
    selectedPolicy = policyResults.supplier_b
    selectedSupplierName = 'Supplier B'
    selectedRiskKey = 'supplier_b'
  }

  // Store a pending approval state only when the policy checks pass.
  let approvalStatus = 'review_required'
  if (selectedPolicy.status === 'pass') {
    approvalStatus = 'pending_approval'
  }

  // Build a MongoDB-ready draft with the final selected supplier and costs.
  const purchaseOrderDraft = {
    item: requirement.item,
    quantity: requirement.quantity,
    supplier: selectedSupplierName,
    unit_rate: selectedQuote.unit_rate,
    subtotal: selectedQuote.quote_price,
    gst_rate_percent: selectedPolicy.gst_rate_percent,
    gst_amount: selectedPolicy.gst_amount,
    total_with_gst: selectedPolicy.total_with_gst,
    delivery_days: selectedQuote.delivery_days,
    budget: requirement.budget,
    deadline_days: requirement.deadline_days,
    policy_status: selectedPolicy.status,
    approval_status: approvalStatus,
    risk_score: mlResponse.evaluation.suppliers[selectedRiskKey].risk_score,
    price_anomaly: mlResponse.evaluation.suppliers[selectedRiskKey].price_anomaly,
    summary: mlResponse.po_summary,
    summary_source: mlResponse.summary_source,
  }

  // Return all quote, policy, risk, anomaly, and summary results together.
  return {
    quotes: {
      supplier_a: supplierAQuote,
      supplier_b: supplierBQuote,
    },
    selected_supplier: selectedSupplier,
    policy_result: {
      supplier_a: policyResults.supplier_a,
      supplier_b: policyResults.supplier_b,
      selected_supplier: selectedSupplier,
    },
    ml_evaluation: mlResponse.evaluation,
    risk_and_anomaly_scores: mlResponse.evaluation.suppliers,
    po_summary: mlResponse.po_summary,
    summary_source: mlResponse.summary_source,
    purchase_order_draft: purchaseOrderDraft,
  }
}
