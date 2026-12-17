const Property = require('../models/Property')
const SiteVisit = require('../models/SiteVisit')
const Conversation = require('../models/Conversation')
const FollowUp = require('../models/FollowUp')
const ApiError = require('../utils/api-error')
const { findPage } = require('../utils/pagination')
const {
  assertAllowedFields,
  assertAllowedQuery,
  assertNestedObject,
  parseEnumParam,
  parseNumberParam,
  parseObjectId,
  parsePagination,
  parseSort,
  escapeRegex,
} = require('../utils/request')

const propertyFields = [
  'referenceCode', 'title', 'description', 'price', 'currency', 'location',
  'bhk', 'propertyType', 'availability', 'isPublished',
]
const locationFields = ['locality', 'city', 'state', 'country', 'postalCode']

function sanitizePropertyBody(body) {
  assertAllowedFields(body, propertyFields)
  assertNestedObject(body, 'location', locationFields)
  return { ...body }
}

function searchTerm(value, field) {
  if (value == null || value === '') return undefined
  const term = String(value).trim()
  if (!term || term.length > 100) {
    throw new ApiError(400, 'INVALID_QUERY', `${field} must contain 1 to 100 characters.`)
  }
  return new RegExp(escapeRegex(term), 'i')
}

function priceRange(query, minName = 'minPrice', maxName = 'maxPrice') {
  const min = parseNumberParam(query, minName, { min: 1 })
  const max = parseNumberParam(query, maxName, { min: 1 })
  if (min !== undefined && max !== undefined && min > max) {
    throw new ApiError(400, 'INVALID_QUERY', `${minName} cannot exceed ${maxName}.`)
  }
  return { min, max }
}

function buildPropertyFilter(query) {
  const filter = {}
  const clauses = []
  const term = searchTerm(query.q, 'q')
  if (term) {
    clauses.push({
      $or: [
        { referenceCode: term },
        { title: term },
        { 'location.city': term },
        { 'location.locality': term },
      ],
    })
  }

  const city = searchTerm(query.city, 'city')
  const locality = searchTerm(query.locality, 'locality')
  const location = searchTerm(query.location, 'location')
  const referenceCode = searchTerm(query.referenceCode, 'referenceCode')
  if (referenceCode) filter.referenceCode = new RegExp(`^${escapeRegex(String(query.referenceCode).trim())}$`, 'i')
  if (city) filter['location.city'] = city
  if (locality) filter['location.locality'] = locality
  if (location) {
    clauses.push({ $or: [{ 'location.city': location }, { 'location.locality': location }] })
  }

  const { min, max } = priceRange(query)
  if (min !== undefined || max !== undefined) {
    filter.price = {}
    if (min !== undefined) filter.price.$gte = min
    if (max !== undefined) filter.price.$lte = max
  }

  const bhk = parseNumberParam(query, 'bhk', { min: 1, max: 20 })
  if (bhk !== undefined && !Number.isInteger(bhk)) {
    throw new ApiError(400, 'INVALID_QUERY', 'bhk must be a whole number.')
  }
  const propertyType = parseEnumParam(query, 'propertyType', Property.schema.path('propertyType').enumValues)
  const availability = parseEnumParam(query, 'availability', Property.schema.path('availability').enumValues)
  if (bhk !== undefined) filter.bhk = bhk
  if (propertyType) filter.propertyType = propertyType
  if (availability) filter.availability = availability
  if (clauses.length) filter.$and = clauses
  return filter
}

async function list(query) {
  assertAllowedQuery(query, ['q', 'city', 'locality', 'location', 'referenceCode', 'minPrice', 'maxPrice', 'bhk', 'propertyType', 'availability', 'sortBy', 'sortOrder', 'page', 'limit'])
  const pagination = parsePagination(query)
  const sort = parseSort(query, ['createdAt', 'updatedAt', 'price', 'title', 'referenceCode'], 'createdAt')
  return findPage(Property, buildPropertyFilter(query), { ...pagination, sort })
}

async function listPublic(query) {
  assertAllowedQuery(query, ['q', 'city', 'locality', 'location', 'referenceCode', 'minPrice', 'maxPrice', 'bhk', 'propertyType', 'availability', 'sortBy', 'sortOrder', 'page', 'limit'])
  const pagination = parsePagination(query)
  const sort = parseSort(query, ['createdAt', 'updatedAt', 'price', 'title', 'referenceCode'], 'createdAt')
  return findPage(Property, { ...buildPropertyFilter(query), isPublished: true }, { ...pagination, sort })
}

async function getById(id) {
  const propertyId = parseObjectId(id)
  const property = await Property.findById(propertyId).lean()
  if (!property) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property was not found.')
  return property
}

async function create(body) {
  const property = await Property.create(sanitizePropertyBody(body))
  return property.toObject()
}

async function update(id, body) {
  const propertyId = parseObjectId(id)
  const payload = sanitizePropertyBody(body)
  const property = await Property.findById(propertyId)
  if (!property) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property was not found.')

  if (payload.location && property.location) {
    payload.location = { ...property.location.toObject(), ...payload.location }
  }
  property.set(payload)
  await property.save()
  return property.toObject()
}

async function remove(id) {
  const propertyId = parseObjectId(id)
  const property = await Property.findById(propertyId)
  if (!property) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property was not found.')

  const [hasVisits, hasConversations, hasFollowUps] = await Promise.all([
    SiteVisit.exists({ property: propertyId }),
    Conversation.exists({ property: propertyId }),
    FollowUp.exists({ property: propertyId }),
  ])
  if (hasVisits || hasConversations || hasFollowUps) {
    throw new ApiError(409, 'PROPERTY_HAS_RELATED_DATA', 'Property has related records and cannot be deleted.')
  }
  await property.deleteOne()
  return { id: propertyId }
}

function matchScoreExpressions(requirements) {
  const parts = []
  if (requirements.locationParts?.length === 2) {
    const [locality, city] = requirements.locationParts.map((part) => part.toLocaleLowerCase())
    parts.push({ $cond: [{ $eq: [{ $toLower: '$location.locality' }, locality] }, 5, 0] })
    parts.push({ $cond: [{ $eq: [{ $toLower: '$location.city' }, city] }, 3, 0] })
  } else if (requirements.locationParts?.length === 1) {
    const location = requirements.locationParts[0].toLocaleLowerCase()
    parts.push({ $cond: [{ $eq: [{ $toLower: '$location.locality' }, location] }, 5, 0] })
    parts.push({ $cond: [{ $eq: [{ $toLower: '$location.city' }, location] }, 3, 0] })
  }
  if (requirements.bhk !== undefined) parts.push({ $cond: [{ $eq: ['$bhk', requirements.bhk] }, 2, 0] })
  if (requirements.propertyType) parts.push({ $cond: [{ $eq: ['$propertyType', requirements.propertyType] }, 2, 0] })
  return parts.length ? { $add: parts } : 0
}

async function match(query) {
  assertAllowedQuery(query, ['budgetMin', 'budgetMax', 'preferredLocation', 'bhk', 'propertyType', 'availability', 'page', 'limit'])
  const pagination = parsePagination(query)
  const { min, max } = priceRange(query, 'budgetMin', 'budgetMax')
  const preferredLocation = query.preferredLocation == null
    ? undefined
    : String(query.preferredLocation).trim()
  if (preferredLocation && (preferredLocation.length > 100 || !preferredLocation)) {
    throw new ApiError(400, 'INVALID_QUERY', 'preferredLocation must contain 1 to 100 characters.')
  }
  const locationParts = preferredLocation
    ? preferredLocation.split(',').map((part) => part.trim()).filter(Boolean)
    : []
  if (locationParts.length > 2) {
    throw new ApiError(400, 'INVALID_QUERY', 'preferredLocation may contain a locality and city separated by a comma.')
  }
  const bhk = parseNumberParam(query, 'bhk', { min: 1, max: 20 })
  if (bhk !== undefined && !Number.isInteger(bhk)) {
    throw new ApiError(400, 'INVALID_QUERY', 'bhk must be a whole number.')
  }
  const propertyType = parseEnumParam(query, 'propertyType', Property.schema.path('propertyType').enumValues)
  const availability = parseEnumParam(query, 'availability', Property.schema.path('availability').enumValues)

  // Matching intentionally returns only currently available listings.
  if (availability && availability !== 'Available') {
    return { data: [], pagination: { page: pagination.page, limit: pagination.limit, total: 0, pages: 0 } }
  }

  const filter = { availability: 'Available', isPublished: true }
  if (min !== undefined || max !== undefined) {
    filter.price = {}
    if (min !== undefined) filter.price.$gte = min
    if (max !== undefined) filter.price.$lte = max
  }
  if (bhk !== undefined) filter.bhk = bhk
  if (propertyType) filter.propertyType = propertyType
  if (locationParts.length === 1) {
    const matcher = new RegExp(escapeRegex(locationParts[0]), 'i')
    filter.$or = [{ 'location.locality': matcher }, { 'location.city': matcher }]
  } else if (locationParts.length === 2) {
    filter.$and = locationParts.map((part, index) => ({
      [index === 0 ? 'location.locality' : 'location.city']: new RegExp(escapeRegex(part), 'i'),
    }))
  }

  const score = matchScoreExpressions({ locationParts, bhk, propertyType })
  const [result] = await Property.aggregate([
    { $match: filter },
    { $addFields: { relevanceScore: score } },
    { $sort: { relevanceScore: -1, updatedAt: -1, _id: -1 } },
    {
      $facet: {
        data: [
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          { $project: { relevanceScore: 0 } },
        ],
        total: [{ $count: 'count' }],
      },
    },
  ])
  const total = result?.total?.[0]?.count || 0
  return {
    data: result?.data || [],
    pagination: { page: pagination.page, limit: pagination.limit, total, pages: Math.ceil(total / pagination.limit) },
  }
}

module.exports = { list, listPublic, getById, create, update, remove, match }
