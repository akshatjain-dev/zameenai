const Lead = require('../models/Lead')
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

const leadFields = [
  'name', 'phone', 'email', 'budget', 'preferredLocation', 'propertyType',
  'bhk', 'purpose', 'source', 'status', 'notes', 'qualification',
]
const budgetFields = ['min', 'max']
const qualificationFields = ['status', 'score', 'budgetConfirmed', 'timeline', 'notes']

function sanitizeLeadBody(body) {
  assertAllowedFields(body, leadFields)
  assertNestedObject(body, 'budget', budgetFields)
  assertNestedObject(body, 'qualification', qualificationFields)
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

function buildLeadFilter(query) {
  const filter = {}
  const clauses = []
  const term = searchTerm(query.q, 'q')
  if (term) clauses.push({ $or: [{ name: term }, { phone: term }] })

  const name = searchTerm(query.name, 'name')
  if (name) filter.name = name
  const phone = searchTerm(query.phone, 'phone')
  if (phone) filter.phone = phone
  const preferredLocation = searchTerm(query.preferredLocation, 'preferredLocation')
  if (preferredLocation) filter.preferredLocation = preferredLocation

  const status = parseEnumParam(query, 'status', Lead.schema.path('status').enumValues)
  const source = parseEnumParam(query, 'source', Lead.schema.path('source').enumValues)
  const propertyType = parseEnumParam(query, 'propertyType', Lead.schema.path('propertyType').enumValues)
  const purpose = parseEnumParam(query, 'purpose', Lead.schema.path('purpose').enumValues)
  if (status) filter.status = status
  if (source) filter.source = source
  if (propertyType) filter.propertyType = propertyType
  if (purpose) filter.purpose = purpose

  const bhk = parseNumberParam(query, 'bhk', { min: 0, max: 20 })
  if (bhk !== undefined) filter.bhk = bhk
  const budgetMin = parseNumberParam(query, 'budgetMin', { min: 0 })
  const budgetMax = parseNumberParam(query, 'budgetMax', { min: 0 })
  if (budgetMin !== undefined && budgetMax !== undefined && budgetMin > budgetMax) {
    throw new ApiError(400, 'INVALID_QUERY', 'budgetMin cannot exceed budgetMax.')
  }
  if (budgetMin !== undefined) filter['budget.max'] = { $gte: budgetMin }
  if (budgetMax !== undefined) filter['budget.min'] = { $lte: budgetMax }
  if (clauses.length) filter.$and = clauses
  return filter
}

async function list(query) {
  assertAllowedQuery(query, ['q', 'name', 'phone', 'status', 'source', 'preferredLocation', 'budgetMin', 'budgetMax', 'propertyType', 'bhk', 'purpose', 'sortBy', 'sortOrder', 'page', 'limit'])
  const pagination = parsePagination(query)
  const sort = parseSort(query, ['createdAt', 'updatedAt', 'name', 'status'], 'createdAt')
  const page = await findPage(Lead, buildLeadFilter(query), { ...pagination, sort })
  return page
}

async function getById(id) {
  const leadId = parseObjectId(id)
  const lead = await Lead.findById(leadId).lean()
  if (!lead) throw new ApiError(404, 'LEAD_NOT_FOUND', 'Lead was not found.')
  return lead
}

async function create(body) {
  const lead = await Lead.create(sanitizeLeadBody(body))
  return lead.toObject()
}

async function update(id, body) {
  const leadId = parseObjectId(id)
  const payload = sanitizeLeadBody(body)
  const lead = await Lead.findById(leadId)
  if (!lead) throw new ApiError(404, 'LEAD_NOT_FOUND', 'Lead was not found.')

  if (payload.budget && lead.budget) payload.budget = { ...lead.budget.toObject(), ...payload.budget }
  if (payload.qualification) {
    payload.qualification = { ...(lead.qualification?.toObject() || {}), ...payload.qualification }
  }
  lead.set(payload)
  await lead.save()
  return lead.toObject()
}

async function remove(id) {
  const leadId = parseObjectId(id)
  const lead = await Lead.findById(leadId)
  if (!lead) throw new ApiError(404, 'LEAD_NOT_FOUND', 'Lead was not found.')

  const [hasVisits, hasConversations, hasFollowUps] = await Promise.all([
    SiteVisit.exists({ lead: leadId }),
    Conversation.exists({ lead: leadId }),
    FollowUp.exists({ lead: leadId }),
  ])
  if (hasVisits || hasConversations || hasFollowUps) {
    throw new ApiError(409, 'LEAD_HAS_RELATED_DATA', 'Lead has related records and cannot be deleted.')
  }
  await lead.deleteOne()
  return { id: leadId }
}

module.exports = { list, getById, create, update, remove }
