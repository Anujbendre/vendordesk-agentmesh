// Use the deployed backend in production and the local backend during development.
const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000'
const PRODUCTION_API_BASE_URL = 'https://vendordesk-agentmesh.onrender.com'

// Read the Vite environment when the module is running inside the frontend app.
let viteEnvironment = {}
if (typeof import.meta.env === 'object' && import.meta.env !== null) {
  viteEnvironment = import.meta.env
}

// Use an absolute origin so API requests cannot accidentally target the frontend.
const configuredApiBaseUrl =
  typeof viteEnvironment.VITE_API_BASE_URL === 'string'
    ? viteEnvironment.VITE_API_BASE_URL.trim()
    : ''
const defaultApiBaseUrl = viteEnvironment.PROD === true
  ? PRODUCTION_API_BASE_URL
  : DEFAULT_API_BASE_URL
const parsedApiBaseUrl = new URL(configuredApiBaseUrl || defaultApiBaseUrl)
if (viteEnvironment.PROD === true) {
  parsedApiBaseUrl.protocol = 'https:'
}
export const API_BASE_URL = parsedApiBaseUrl.origin.replace(/\/+$/, '')

// Store the public endpoint paths used for agent and ML requests.
const AGENT_ENDPOINTS = {
  'supplier-a': '/api/agents/supplier-a/',
  'supplier-b': '/api/agents/supplier-b/',
  'policy-check': '/api/agents/policy-check/',
}
const ML_EVALUATION_ENDPOINT = '/api/ml/evaluate/'

// Keep optional persistence paths together for when backend save routes are added.
const SAVE_ENDPOINTS = {
  request: '/api/requests/save/',
  agentLogs: '/api/logs/save/',
  purchaseOrder: '/api/po/save/',
}

// Preserve HTTP status information so optional save routes can be detected.
class ApiRequestError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
  }
}

// Join the configured base URL and an API path without duplicate separators.
function buildApiUrl(endpoint) {
  if (typeof endpoint !== 'string') {
    throw new TypeError('API endpoint must be a string.')
  }

  const normalizedEndpoint = endpoint.trim().replace(/^\/+|\/+$/g, '')
  if (!normalizedEndpoint.startsWith('api/')) {
    throw new Error('API endpoint must be under /api/.')
  }

  const requestUrl = new URL(`${API_BASE_URL}/${normalizedEndpoint}/`)
  if (
    requestUrl.origin !== API_BASE_URL
    || !requestUrl.pathname.startsWith('/api/')
  ) {
    throw new Error('API request URL must target the configured backend API.')
  }

  return requestUrl.href
}

// Decode backend responses and report HTTP or JSON errors to the caller.
async function readJsonResponse(response) {
  const responseText = await response.text()
  let responseData = null

  if (responseText !== '') {
    try {
      responseData = JSON.parse(responseText)
    } catch (error) {
      if (error instanceof SyntaxError && response.ok) {
        throw new Error('The backend returned a response that was not valid JSON.')
      }
      if (!(error instanceof SyntaxError)) {
        throw error
      }
    }
  }

  if (!response.ok) {
    let message = `Backend request failed with status ${response.status}.`
    if (
      responseData !== null
      && typeof responseData === 'object'
      && typeof responseData.error === 'string'
    ) {
      message = responseData.error
    }
    throw new ApiRequestError(message, response.status)
  }

  return responseData
}

// Send a POST request with a JSON body to the selected backend endpoint.
async function postJson(endpoint, payload) {
  const requestUrl = buildApiUrl(endpoint)
  const requestOptions = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  }
  const response = await fetch(requestUrl, requestOptions)

  return readJsonResponse(response)
}

// Send data to an optional save endpoint without hiding other request failures.
async function saveWhenAvailable(endpoint, payload) {
  try {
    const savedData = await postJson(endpoint, payload)
    return {
      available: true,
      saved: true,
      data: savedData,
    }
  } catch (error) {
    if (
      error instanceof ApiRequestError
      && (error.status === 404 || error.status === 405)
    ) {
      return {
        available: false,
        saved: false,
        message: 'The backend save endpoint is not available yet.',
      }
    }

    throw error
  }
}

// Send a POST request to one of the known procurement agent endpoints.
export async function postBackendRequest(endpoint, payload) {
  return postJson(endpoint, payload)
}

// Send a POST request to one of the known procurement agent endpoints.
export async function postAgentRequest(agentId, payload) {
  const endpoint = AGENT_ENDPOINTS[agentId]
  if (!endpoint) {
    throw new Error(`Unknown procurement agent: ${agentId}.`)
  }

  return postBackendRequest(endpoint, payload)
}

// Request a quote from Supplier A.
export async function getSupplierAQuote(requirement) {
  return postAgentRequest('supplier-a', requirement)
}

// Request a quote from Supplier B.
export async function getSupplierBQuote(requirement) {
  return postAgentRequest('supplier-b', requirement)
}

// Submit a quote and procurement details for the GST and budget policy check.
export async function checkProcurementPolicy(policyRequest) {
  return postAgentRequest('policy-check', policyRequest)
}

// Submit supplier quotes for ML evaluation and PO summary generation.
export async function evaluateProcurement(evaluationRequest) {
  return postJson(ML_EVALUATION_ENDPOINT, evaluationRequest)
}

// Load the public agent manifest for the Agent Mesh view.
export async function getAgentManifest() {
  const response = await fetch('/agents.json')
  return readJsonResponse(response)
}

// Save the final procurement request when its backend endpoint is available.
export async function saveFinalRequest(requestData) {
  return saveWhenAvailable(SAVE_ENDPOINTS.request, requestData)
}

// Save agent trace entries when their backend endpoint is available.
export async function saveAgentLogs(agentLogs) {
  return saveWhenAvailable(SAVE_ENDPOINTS.agentLogs, { logs: agentLogs })
}

// Save a draft purchase order when its backend endpoint is available.
export async function savePurchaseOrderDraft(purchaseOrderDraft) {
  return saveWhenAvailable(SAVE_ENDPOINTS.purchaseOrder, purchaseOrderDraft)
}
