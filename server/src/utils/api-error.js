class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.statusCode = status
    this.code = code
    this.details = details
    this.expose = status < 500
  }
}

module.exports = ApiError

