const { randomUUID } = require('node:crypto')

function requestDiagnostics(req, res, next) {
  const requestId = randomUUID()
  const startedAt = process.hrtime.bigint()
  req.requestId = requestId
  res.setHeader('X-Request-ID', requestId)
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6
    const route = req.route?.path
      ? `${req.baseUrl || ''}${req.route.path}`
      : req.path.startsWith('/api/') ? '/api/[unmatched]' : req.path
    const entry = { requestId, method: req.method, route, statusCode: res.statusCode, durationMs: Math.round(durationMs * 100) / 100 }
    if (res.statusCode >= 500) console.error('[http-request]', entry)
    else console.info('[http-request]', entry)
  })
  next()
}

module.exports = requestDiagnostics
