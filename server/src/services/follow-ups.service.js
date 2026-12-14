const Lead = require('../models/Lead')
const Property = require('../models/Property')
const SiteVisit = require('../models/SiteVisit')
const Conversation = require('../models/Conversation')
const FollowUp = require('../models/FollowUp')
const ApiError = require('../utils/api-error')
const { findPage } = require('../utils/pagination')
const {
  assertAllowedFields,
  assertAllowedQuery,
  parseDateParam,
  parseEnumParam,
  parseObjectId,
  parsePagination,
  parseSort,
} = require('../utils/request')

const followUpFields = [
  'lead', 'conversation', 'property', 'siteVisit', 'type', 'scheduledAt',
  'status', 'completedAt', 'priority', 'notes',
]

function sanitizeBody(body) {
  assertAllowedFields(body, followUpFields)
  const payload = { ...body }
  for (const field of ['lead', 'conversation', 'property', 'siteVisit']) {
    if (Object.hasOwn(payload, field) && payload[field] != null) {
      payload[field] = parseObjectId(payload[field], field)
    }
  }
  return payload
}

async function ensureReferences({ lead, conversation, property, siteVisit }) {
  const [leadRecord, propertyRecord, conversationRecord, siteVisitRecord] = await Promise.all([
    Lead.findById(lead).select('_id').lean(),
    property ? Property.findById(property).select('_id').lean() : null,
    conversation ? Conversation.findById(conversation).select('lead property').lean() : null,
    siteVisit ? SiteVisit.findById(siteVisit).select('lead property').lean() : null,
  ])

  if (!leadRecord) throw new ApiError(404, 'LEAD_NOT_FOUND', 'Lead was not found.')
  if (property && !propertyRecord) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property was not found.')
  if (conversation && !conversationRecord) throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation was not found.')
  if (siteVisit && !siteVisitRecord) throw new ApiError(404, 'SITE_VISIT_NOT_FOUND', 'Site visit was not found.')
  if (conversationRecord && conversationRecord.lead.toString() !== lead.toString()) {
    throw new ApiError(400, 'REFERENCE_MISMATCH', 'Conversation must belong to the selected lead.')
  }
  if (siteVisitRecord && siteVisitRecord.lead.toString() !== lead.toString()) {
    throw new ApiError(400, 'REFERENCE_MISMATCH', 'Site visit must belong to the selected lead.')
  }
  if (property && siteVisitRecord && siteVisitRecord.property.toString() !== property.toString()) {
    throw new ApiError(400, 'REFERENCE_MISMATCH', 'Property must match the selected site visit.')
  }
  if (property && conversationRecord?.property && conversationRecord.property.toString() !== property.toString()) {
    throw new ApiError(400, 'REFERENCE_MISMATCH', 'Property must match the selected conversation.')
  }
}

function buildFilter(query) {
  const filter = {}
  if (query.leadId) filter.lead = parseObjectId(String(query.leadId), 'leadId')
  if (query.propertyId) filter.property = parseObjectId(String(query.propertyId), 'propertyId')
  const statusInput = query.status == null ? undefined : String(query.status)
  const overdueFlag = query.overdue == null ? undefined : String(query.overdue).toLowerCase()
  if (overdueFlag != null && !['true', 'false'].includes(overdueFlag)) {
    throw new ApiError(400, 'INVALID_QUERY', 'overdue must be true or false.')
  }
  if (statusInput === 'Overdue' && overdueFlag === 'false') {
    throw new ApiError(400, 'INVALID_QUERY', 'status=Overdue conflicts with overdue=false.')
  }
  const overdue = statusInput === 'Overdue' || overdueFlag === 'true'
  if (statusInput && statusInput !== 'Overdue') {
    filter.status = parseEnumParam(query, 'status', FollowUp.schema.path('status').enumValues)
  }
  if (overdue) {
    if (filter.status && filter.status !== 'Pending') {
      throw new ApiError(400, 'INVALID_QUERY', 'Overdue follow-ups must have Pending status.')
    }
    filter.status = 'Pending'
  } else if (overdueFlag === 'false') {
    if (filter.status && filter.status !== 'Pending') {
      throw new ApiError(400, 'INVALID_QUERY', 'overdue=false can only be combined with Pending status.')
    }
    filter.status = 'Pending'
  }

  let lowerBound
  let upperBound
  let upperExclusive = false
  if (overdue) {
    upperBound = new Date()
    upperExclusive = true
  } else if (overdueFlag === 'false') {
    lowerBound = new Date()
  }

  const priority = parseEnumParam(query, 'priority', FollowUp.schema.path('priority').enumValues)
  if (priority) filter.priority = priority
  const from = parseDateParam(query, 'from')
  const to = parseDateParam(query, 'to')
  if (from && (!lowerBound || from > lowerBound)) lowerBound = from
  if (to && (!upperBound || to < upperBound)) {
    upperBound = to
    upperExclusive = false
  }
  if (lowerBound && upperBound && lowerBound > upperBound) {
    throw new ApiError(400, 'INVALID_QUERY', 'from cannot be later than to.')
  }
  if (lowerBound || upperBound) {
    filter.scheduledAt = {}
    if (lowerBound) filter.scheduledAt.$gte = lowerBound
    if (upperBound) filter.scheduledAt[upperExclusive ? '$lt' : '$lte'] = upperBound
  }
  return filter
}

async function list(query) {
  assertAllowedQuery(query, ['leadId', 'propertyId', 'status', 'overdue', 'priority', 'from', 'to', 'sortBy', 'sortOrder', 'page', 'limit'])
  const pagination = parsePagination(query)
  const sort = parseSort(query, ['scheduledAt', 'createdAt', 'updatedAt', 'priority'], 'scheduledAt', 'asc')
  return findPage(FollowUp, buildFilter(query), { ...pagination, sort })
}

async function getById(id) {
  const followUpId = parseObjectId(id)
  const followUp = await FollowUp.findById(followUpId).lean()
  if (!followUp) throw new ApiError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up was not found.')
  return followUp
}

function normalizeCompletion(payload, currentStatus, currentCompletedAt) {
  const status = payload.status || currentStatus || 'Pending'
  if (status === 'Completed') {
    if (!Object.hasOwn(payload, 'completedAt') || !payload.completedAt) {
      payload.completedAt = currentCompletedAt || new Date()
    }
  } else if (Object.hasOwn(payload, 'completedAt') && payload.completedAt != null) {
    throw new ApiError(400, 'INVALID_COMPLETION', 'completedAt can only be set when status is Completed.')
  } else if (currentStatus === 'Completed') {
    payload.completedAt = undefined
  }
  return status
}

async function create(body) {
  const payload = sanitizeBody(body)
  if (!payload.lead || !payload.type || !payload.scheduledAt) {
    throw new ApiError(400, 'INVALID_BODY', 'lead, type, and scheduledAt are required.')
  }
  const status = normalizeCompletion(payload)
  await ensureReferences(payload)
  const followUp = await FollowUp.create({ ...payload, status })
  return followUp.toObject()
}

async function update(id, body) {
  const followUpId = parseObjectId(id)
  const payload = sanitizeBody(body)
  const followUp = await FollowUp.findById(followUpId)
  if (!followUp) throw new ApiError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up was not found.')

  const status = normalizeCompletion(payload, followUp.status, followUp.completedAt)
  const refs = {
    lead: payload.lead || followUp.lead.toString(),
    conversation: Object.hasOwn(payload, 'conversation') ? payload.conversation : followUp.conversation?.toString(),
    property: Object.hasOwn(payload, 'property') ? payload.property : followUp.property?.toString(),
    siteVisit: Object.hasOwn(payload, 'siteVisit') ? payload.siteVisit : followUp.siteVisit?.toString(),
  }
  await ensureReferences(refs)
  followUp.set({ ...payload, status })
  await followUp.save()
  return followUp.toObject()
}

async function remove(id) {
  const followUpId = parseObjectId(id)
  const followUp = await FollowUp.findById(followUpId)
  if (!followUp) throw new ApiError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up was not found.')
  await followUp.deleteOne()
  return { id: followUpId }
}

module.exports = { list, getById, create, update, remove }
