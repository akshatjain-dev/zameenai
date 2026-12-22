process.env.NODE_ENV = 'test'
process.env.TRUST_PROXY = '1'

const test = require('node:test')
const assert = require('node:assert/strict')
const app = require('../src/app')

test('one trusted proxy hop lets the API rate limiter process forwarded client IPs', async () => {
  assert.equal(app.get('trust proxy'), 1)

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/proxy-trust-test`, {
      headers: { 'X-Forwarded-For': '203.0.113.42' },
    })

    assert.equal(response.status, 404)
    assert.ok(response.headers.has('ratelimit'))
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})

test('forwarded client IPs get independent rate limits without proxy validation errors or sensitive diagnostic values', async () => {
  const logs = []
  const originalInfo = console.info
  const originalError = console.error
  console.info = (...args) => logs.push(args)
  console.error = (...args) => logs.push(args)
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/proxy-trust-test?secret-query=do-not-log`
    let first
    for (let i = 0; i < 301; i += 1) {
      first = await fetch(url, { headers: { 'X-Forwarded-For': '203.0.113.42', Authorization: 'Bearer do-not-log' } })
      if (first.status === 429) break
    }
    assert.equal(first.status, 429)
    const other = await fetch(url, { headers: { 'X-Forwarded-For': '203.0.113.43' } })
    assert.equal(other.status, 404)
    assert.match(other.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i)

    const serializedLogs = JSON.stringify(logs)
    assert.doesNotMatch(serializedLogs, /ERR_ERL_UNEXPECTED_X_FORWARDED_FOR/)
    assert.doesNotMatch(serializedLogs, /do-not-log|203\.0\.113\.42|203\.0\.113\.43/)
    const diagnostic = logs.find((items) => items[0] === '[http-request]' && items[1].requestId === other.headers.get('x-request-id'))
    assert.ok(diagnostic)
    const entry = diagnostic[1]
    assert.equal(entry.requestId, other.headers.get('x-request-id'))
    assert.equal(entry.method, 'GET')
    assert.equal(entry.route, '/api/[unmatched]')
    assert.equal(entry.statusCode, 404)
    assert.equal(typeof entry.durationMs, 'number')
  } finally {
    console.info = originalInfo
    console.error = originalError
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})
