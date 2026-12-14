const config = require('../config/env')
const ApiError = require('../utils/api-error')

function developmentOnly(_req, _res, next) {
  if (config.isProduction) {
    const error = new ApiError(
      503,
      'API_DISABLED',
      'Management APIs are disabled until authentication is configured.',
    )
    error.expose = true
    return next(error)
  }
  return next()
}

module.exports = developmentOnly

