const ApiError = require('./api-error')

function assertObjectBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_BODY', 'Request body must be a JSON object.')
  }
}

function assertAllowedFields(body, allowedFields) {
  assertObjectBody(body)
  const allowed = new Set(allowedFields)
  const unsupported = Object.keys(body).filter((field) => !allowed.has(field))
  if (unsupported.length) {
    throw new ApiError(400, 'UNSUPPORTED_FIELDS', 'Request contains unsupported fields.', {
      fields: unsupported,
    })
  }
}

function assertAllowedQuery(query, allowedFields) {
  const allowed = new Set(allowedFields)
  const unsupported = Object.keys(query).filter((field) => !allowed.has(field))
  if (unsupported.length) {
    throw new ApiError(400, 'UNSUPPORTED_QUERY_FIELDS', 'Query contains unsupported fields.', {
      fields: unsupported,
    })
  }
  for (const [field, value] of Object.entries(query)) {
    if (typeof value !== 'string') {
      throw new ApiError(400, 'INVALID_QUERY', `${field} must be provided once as a scalar value.`)
    }
  }
}

function pickFields(body, fields) {
  const picked = {}
  for (const field of fields) {
    if (Object.hasOwn(body, field)) picked[field] = body[field]
  }
  return picked
}

function assertNestedObject(body, field, allowedFields) {
  if (!Object.hasOwn(body, field)) return
  const value = body[field]
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'INVALID_BODY', `${field} must be an object.`)
  }
  assertAllowedFields(value, allowedFields)
}

function parseObjectId(value, field = 'id') {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw new ApiError(400, 'INVALID_ID', `${field} must be a valid MongoDB ObjectId.`)
  }
  return value
}

function parseNumberParam(query, field, { min = -Infinity, max = Infinity } = {}) {
  if (query[field] == null || query[field] === '') return undefined
  const value = Number(query[field])
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ApiError(400, 'INVALID_QUERY', `${field} must be a number between ${min} and ${max}.`)
  }
  return value
}

function parseEnumParam(query, field, values) {
  if (query[field] == null || query[field] === '') return undefined
  const value = String(query[field])
  if (!values.includes(value)) {
    throw new ApiError(400, 'INVALID_QUERY', `${field} has an unsupported value.`)
  }
  return value
}

function parsePagination(query) {
  const page = query.page == null ? 1 : Number(query.page)
  const limit = query.limit == null ? 20 : Number(query.limit)
  if (!Number.isInteger(page) || page < 1) {
    throw new ApiError(400, 'INVALID_PAGINATION', 'page must be a positive integer.')
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError(400, 'INVALID_PAGINATION', 'limit must be an integer between 1 and 100.')
  }
  return { page, limit, skip: (page - 1) * limit }
}

function parseSort(query, allowedFields, defaultField, defaultDirection = 'desc') {
  const field = query.sortBy == null ? defaultField : String(query.sortBy)
  const order = query.sortOrder == null ? defaultDirection : String(query.sortOrder).toLowerCase()
  if (!allowedFields.includes(field)) {
    throw new ApiError(400, 'INVALID_SORT', 'sortBy is not supported.')
  }
  if (!['asc', 'desc'].includes(order)) {
    throw new ApiError(400, 'INVALID_SORT', 'sortOrder must be asc or desc.')
  }
  const direction = order === 'asc' ? 1 : -1
  return { [field]: direction, _id: direction }
}

function parseDateParam(query, field) {
  if (query[field] == null || query[field] === '') return undefined
  const value = String(query[field])
  const date = new Date(value)
  if (!Number.isFinite(date.valueOf())) {
    throw new ApiError(400, 'INVALID_QUERY', `${field} must be a valid date.`)
  }
  return date
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function validateDateOnly(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, 'INVALID_DATE', `${field} must use YYYY-MM-DD format.`)
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, 'INVALID_DATE', `${field} must be a valid calendar date.`)
  }
  return date
}

module.exports = {
  assertObjectBody,
  assertAllowedFields,
  assertAllowedQuery,
  assertNestedObject,
  pickFields,
  parseObjectId,
  parseNumberParam,
  parseEnumParam,
  parsePagination,
  parseSort,
  parseDateParam,
  escapeRegex,
  validateDateOnly,
}

