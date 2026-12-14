function getStatus(error) {
  if (error.type === 'entity.too.large') return 413
  if (error.type === 'entity.parse.failed') return 400
  if (error.name === 'ValidationError' || error.name === 'CastError') return 400
  if (error.code === 11000) return 409

  const status = Number(error.status || error.statusCode)
  return Number.isInteger(status) && status >= 400 && status <= 599 ? status : 500
}

function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error)

  const status = getStatus(error)
  const duplicateSiteVisit = error.code === 11000 && error.keyPattern?.activeBookingKey
  let code = 'INTERNAL_SERVER_ERROR'
  if (duplicateSiteVisit) code = 'DUPLICATE_SITE_VISIT'
  else if (error.code === 11000) code = 'DUPLICATE_RESOURCE'
  else if (typeof error.code === 'string') code = error.code
  else if (error.name === 'ValidationError') code = 'VALIDATION_ERROR'
  else if (error.name === 'CastError') code = 'INVALID_VALUE'
  else if (status === 404) code = 'NOT_FOUND'
  else if (status === 413) code = 'PAYLOAD_TOO_LARGE'
  else if (status === 400) code = 'BAD_REQUEST'
  else if (status === 403) code = 'FORBIDDEN'

  let message = 'The request could not be processed.'
  if (duplicateSiteVisit) message = 'An active visit is already booked for this lead, property, and time.'
  else if (error.expose === true && typeof error.message === 'string') message = error.message
  else if (status >= 500) message = 'An unexpected error occurred.'
  else if (status === 404) message = 'The requested resource was not found.'
  else if (status === 413) message = 'The request body is too large.'
  else if (status === 403) message = 'This request origin is not allowed.'
  else if (status === 409) message = 'The request conflicts with existing data.'

  if (status >= 500 && error.expose !== true) {
    console.error('[api-error]', { name: error.name || 'Error', code: error.code || undefined })
  }

  const details = error.details || (error.name === 'ValidationError'
    ? Object.keys(error.errors || {}).map((field) => ({ field, message: 'Invalid value.' }))
    : undefined)

  return res.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  })
}

module.exports = errorHandler

