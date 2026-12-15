const { timingSafeEqual } = require('node:crypto')
const config = require('../config/env')
const ApiError = require('../utils/api-error')

function requireLeadIntegrationKey(req, _res, next) {
  const expected = config.leadIntegrationApiKey
  if (!expected || Buffer.byteLength(expected) < 32) {
    return next(new ApiError(503, 'INTEGRATION_DISABLED', 'Lead integration is not configured.'))
  }

  const authorization = req.get('authorization') || ''
  const match = /^Bearer ([^\s]+)$/i.exec(authorization)
  const provided = match?.[1]
  if (!provided) {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Valid integration credentials are required.'))
  }

  const expectedBuffer = Buffer.from(expected)
  const providedBuffer = Buffer.from(provided)
  if (expectedBuffer.length !== providedBuffer.length || !timingSafeEqual(expectedBuffer, providedBuffer)) {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Valid integration credentials are required.'))
  }

  return next()
}

module.exports = requireLeadIntegrationKey
