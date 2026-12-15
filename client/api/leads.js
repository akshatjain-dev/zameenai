const DEFAULT_API_BASE_URL = 'https://zameen-ai.onrender.com/api'
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const MAX_BODY_BYTES = 32 * 1024

function sendJson(res, status, payload) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(status).json(payload)
  }
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
  return undefined
}

function errorResponse(code, message) {
  return { success: false, error: { code, message } }
}

function header(req, name) {
  const value = req.headers?.[name.toLowerCase()]
  return Array.isArray(value) ? value[0] : value
}

async function readJsonBody(req) {
  if (req.body != null) {
    if (typeof req.body === 'string') return JSON.parse(req.body)
    return req.body
  }

  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) {
      const error = new Error('Request body is too large.')
      error.status = 413
      throw error
    }
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function mapWebsiteLead(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const city = body.city ?? body.preferredLocation
  return {
    name: body.name,
    phone: body.phone,
    ...(body.email != null ? { email: body.email } : {}),
    purpose: body.purpose,
    city,
    budget: body.budget,
    propertyType: body.propertyType,
    ...(body.bhk != null ? { bhk: body.bhk } : {}),
    ...(body.notes != null ? { notes: body.notes } : {}),
  }
}

export default async function leadsHandler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, errorResponse('METHOD_NOT_ALLOWED', 'Only POST is supported.'))
  }

  const integrationKey = process.env.LEAD_INTEGRATION_API_KEY
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY
  if (!integrationKey || Buffer.byteLength(integrationKey) < 32 || !turnstileSecret) {
    return sendJson(res, 503, errorResponse('INTEGRATION_NOT_CONFIGURED', 'Lead submission is temporarily unavailable.'))
  }

  const idempotencyKey = header(req, 'idempotency-key')
  const captchaToken = header(req, 'x-turnstile-token')
  if (!idempotencyKey || !captchaToken) {
    return sendJson(res, 400, errorResponse('VERIFICATION_REQUIRED', 'A request key and human verification are required.'))
  }

  let websiteLead
  try {
    websiteLead = mapWebsiteLead(await readJsonBody(req))
  } catch (error) {
    const status = error.status || 400
    return sendJson(res, status, errorResponse('INVALID_REQUEST', status === 413 ? 'Request body is too large.' : 'Request body must be valid JSON.'))
  }
  if (!websiteLead) {
    return sendJson(res, 400, errorResponse('INVALID_REQUEST', 'Request body must be a JSON object.'))
  }

  let verification
  try {
    verification = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: turnstileSecret, response: captchaToken }),
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    return sendJson(res, 502, errorResponse('VERIFICATION_UNAVAILABLE', 'Human verification is temporarily unavailable.'))
  }
  if (!verification.ok) {
    return sendJson(res, 502, errorResponse('VERIFICATION_UNAVAILABLE', 'Human verification is temporarily unavailable.'))
  }

  let verificationResult
  try {
    verificationResult = await verification.json()
  } catch {
    return sendJson(res, 502, errorResponse('VERIFICATION_UNAVAILABLE', 'Human verification returned an invalid response.'))
  }
  if (!verificationResult
    || verificationResult.success !== true
    || verificationResult.action !== 'lead_submission') {
    return sendJson(res, 400, errorResponse('CAPTCHA_INVALID', 'Human verification failed. Please try again.'))
  }

  const apiBaseUrl = (process.env.ZAMEENAI_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/+$/, '')
  let backendResponse
  try {
    backendResponse = await fetch(`${apiBaseUrl}/integrations/website/leads`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${integrationKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(websiteLead),
      signal: AbortSignal.timeout(10000),
    })
  } catch {
    return sendJson(res, 502, errorResponse('LEAD_SERVICE_UNAVAILABLE', 'Could not submit the enquiry. Please try again.'))
  }

  let payload
  try {
    payload = await backendResponse.json()
  } catch {
    return sendJson(res, 502, errorResponse('LEAD_SERVICE_UNAVAILABLE', 'The lead service returned an invalid response.'))
  }
  const replayed = backendResponse.headers.get('Idempotency-Replayed')
  if (replayed) res.setHeader('Idempotency-Replayed', replayed)
  return sendJson(res, backendResponse.status, payload)
}
