import test from 'node:test'
import assert from 'node:assert/strict'
import leadsHandler from '../api/leads.js'

function responseStub() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    status(statusCode) {
      this.statusCode = statusCode
      return this
    },
    json(payload) {
      this.payload = payload
      return this
    },
  }
}

function setEnvironment(values) {
  const previous = {}
  for (const [name, value] of Object.entries(values)) {
    previous[name] = process.env[name]
    process.env[name] = value
  }
  return () => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
}

test('website proxy verifies Turnstile and forwards an authenticated, idempotent request', async () => {
  const restore = setEnvironment({
    LEAD_INTEGRATION_API_KEY: 'test-server-side-lead-integration-key',
    TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
    ZAMEENAI_API_BASE_URL: 'https://api.example.test/api',
  })
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    if (String(url).includes('siteverify')) {
      return { ok: true, json: async () => ({ success: true, action: 'lead_submission' }) }
    }
    return {
      ok: true,
      status: 201,
      headers: new Headers(),
      json: async () => ({ success: true, data: { _id: 'lead-id' } }),
    }
  }

  try {
    const res = responseStub()
    await leadsHandler({
      method: 'POST',
      headers: {
        'x-turnstile-token': 'verified-token',
        'idempotency-key': 'frontend-request-0001',
      },
      body: {
        name: 'Asha Sharma',
        phone: '+91 98765 43210',
        purpose: 'Buy',
        preferredLocation: 'Jaipur',
        budget: { max: 4500000 },
        propertyType: 'Apartment',
      },
    }, res)

    assert.equal(res.statusCode, 201)
    assert.deepEqual(res.payload, { success: true, data: { _id: 'lead-id' } })
    assert.equal(calls.length, 2)
    const backendCall = calls[1]
    assert.equal(backendCall.url, 'https://api.example.test/api/integrations/website/leads')
    assert.equal(backendCall.options.headers.Authorization, 'Bearer test-server-side-lead-integration-key')
    assert.equal(backendCall.options.headers['Idempotency-Key'], 'frontend-request-0001')
    assert.deepEqual(JSON.parse(backendCall.options.body), {
      name: 'Asha Sharma',
      phone: '+91 98765 43210',
      purpose: 'Buy',
      city: 'Jaipur',
      budget: { max: 4500000 },
      propertyType: 'Apartment',
    })
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})

test('website proxy rejects failed human verification without calling the backend', async () => {
  const restore = setEnvironment({
    LEAD_INTEGRATION_API_KEY: 'test-server-side-lead-integration-key',
    TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
  })
  const originalFetch = globalThis.fetch
  let fetchCount = 0
  globalThis.fetch = async () => {
    fetchCount += 1
    return { ok: true, json: async () => ({ success: false }) }
  }

  try {
    const res = responseStub()
    await leadsHandler({
      method: 'POST',
      headers: { 'x-turnstile-token': 'invalid-token', 'idempotency-key': 'frontend-request-0002' },
      body: { name: 'Asha' },
    }, res)
    assert.equal(res.statusCode, 400)
    assert.equal(res.payload.error.code, 'CAPTCHA_INVALID')
    assert.equal(fetchCount, 1)
  } finally {
    globalThis.fetch = originalFetch
    restore()
  }
})
