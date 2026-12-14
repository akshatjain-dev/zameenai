const Lead = require('../models/Lead')
const Property = require('../models/Property')
const SiteVisit = require('../models/SiteVisit')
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
  validateDateOnly,
} = require('../utils/request')

const visitFields = ['lead', 'property', 'visitDate', 'visitTime', 'timeZone', 'bookingStatus', 'notes']
const activeStatuses = ['Requested', 'Confirmed', 'Rescheduled']

function sanitizeVisitBody(body) {
  assertAllowedFields(body, visitFields)
  const payload = { ...body }
  if (Object.hasOwn(payload, 'visitDate')) payload.visitDate = validateDateOnly(payload.visitDate, 'visitDate')
  if (Object.hasOwn(payload, 'lead')) payload.lead = parseObjectId(payload.lead, 'lead')
  if (Object.hasOwn(payload, 'property')) payload.property = parseObjectId(payload.property, 'property')
  return payload
}

function currentLocalDateTime(timeZone) {
  let parts
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date())
  } catch {
    throw new ApiError(400, 'INVALID_TIME_ZONE', 'timeZone must be a valid IANA time zone.')
  }
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return { date: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}` }
}

function isInPast(visitDate, visitTime, timeZone) {
  const scheduledDate = visitDate.toISOString().slice(0, 10)
  const now = currentLocalDateTime(timeZone)
  return scheduledDate < now.date || (scheduledDate === now.date && visitTime <= now.time)
}

async function ensureRelatedRecords(leadId, propertyId) {
  const [lead, property] = await Promise.all([
    Lead.exists({ _id: leadId }),
    Property.exists({ _id: propertyId }),
  ])
  if (!lead) throw new ApiError(404, 'LEAD_NOT_FOUND', 'Lead was not found.')
  if (!property) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property was not found.')
}

async function ensureNoDuplicate({ lead, property, visitDate, visitTime, timeZone, excludeId }) {
  const filter = {
    lead,
    property,
    visitDate,
    visitTime,
    timeZone,
    bookingStatus: { $in: activeStatuses },
  }
  if (excludeId) filter._id = { $ne: excludeId }
  if (await SiteVisit.exists(filter)) {
    throw new ApiError(409, 'DUPLICATE_SITE_VISIT', 'An active visit is already booked for this lead, property, and time.')
  }
}

function ensureFuture(schedule, status) {
  if (activeStatuses.includes(status) && isInPast(schedule.visitDate, schedule.visitTime, schedule.timeZone)) {
    throw new ApiError(400, 'VISIT_IN_PAST', 'A site visit must be scheduled for a future date and time.')
  }
}

function buildFilter(query) {
  const filter = {}
  const leadId = query.leadId ? parseObjectId(String(query.leadId), 'leadId') : undefined
  const propertyId = query.propertyId ? parseObjectId(String(query.propertyId), 'propertyId') : undefined
  const status = parseEnumParam(query, 'status', SiteVisit.schema.path('bookingStatus').enumValues)
  const bookingStatus = parseEnumParam(query, 'bookingStatus', SiteVisit.schema.path('bookingStatus').enumValues)
  if (leadId) filter.lead = leadId
  if (propertyId) filter.property = propertyId
  if (status && bookingStatus && status !== bookingStatus) {
    throw new ApiError(400, 'INVALID_QUERY', 'status and bookingStatus cannot conflict.')
  }
  if (status || bookingStatus) filter.bookingStatus = status || bookingStatus
  const from = parseDateParam(query, 'from')
  const to = parseDateParam(query, 'to')
  if (from && to && from > to) throw new ApiError(400, 'INVALID_QUERY', 'from cannot be later than to.')
  if (from || to) {
    filter.visitDate = {}
    if (from) filter.visitDate.$gte = from
    if (to) filter.visitDate.$lte = to
  }
  return filter
}

async function list(query) {
  assertAllowedQuery(query, ['leadId', 'propertyId', 'status', 'bookingStatus', 'from', 'to', 'sortBy', 'sortOrder', 'page', 'limit'])
  const pagination = parsePagination(query)
  const sort = parseSort(query, ['visitDate', 'createdAt', 'updatedAt', 'bookingStatus'], 'visitDate', 'asc')
  return findPage(SiteVisit, buildFilter(query), { ...pagination, sort })
}

async function getById(id) {
  const visitId = parseObjectId(id)
  const visit = await SiteVisit.findById(visitId).lean()
  if (!visit) throw new ApiError(404, 'SITE_VISIT_NOT_FOUND', 'Site visit was not found.')
  return visit
}

async function create(body) {
  const payload = sanitizeVisitBody(body)
  if (!payload.lead || !payload.property || !payload.visitDate || !payload.visitTime) {
    throw new ApiError(400, 'INVALID_BODY', 'lead, property, visitDate, and visitTime are required.')
  }
  const schedule = {
    visitDate: payload.visitDate,
    visitTime: payload.visitTime,
    timeZone: payload.timeZone || 'Asia/Kolkata',
  }
  const status = payload.bookingStatus || 'Requested'
  if (!['Requested', 'Confirmed'].includes(status)) {
    throw new ApiError(400, 'INVALID_BOOKING_STATUS', 'New site visits must be Requested or Confirmed.')
  }
  await ensureRelatedRecords(payload.lead, payload.property)
  ensureFuture(schedule, status)
  await ensureNoDuplicate({ lead: payload.lead, property: payload.property, ...schedule })
  const visit = await SiteVisit.create(payload)
  const result = visit.toObject()
  delete result.activeBookingKey
  return result
}

async function update(id, body) {
  const visitId = parseObjectId(id)
  const payload = sanitizeVisitBody(body)
  const visit = await SiteVisit.findById(visitId)
  if (!visit) throw new ApiError(404, 'SITE_VISIT_NOT_FOUND', 'Site visit was not found.')

  const schedule = {
    lead: payload.lead || visit.lead.toString(),
    property: payload.property || visit.property.toString(),
    visitDate: payload.visitDate || visit.visitDate,
    visitTime: payload.visitTime || visit.visitTime,
    timeZone: payload.timeZone || visit.timeZone,
  }
  const status = payload.bookingStatus || visit.bookingStatus
  await ensureRelatedRecords(schedule.lead, schedule.property)
  ensureFuture(schedule, status)
  if (activeStatuses.includes(status)) await ensureNoDuplicate({ ...schedule, excludeId: visitId })
  visit.set(payload)
  await visit.save()
  const result = visit.toObject()
  delete result.activeBookingKey
  return result
}

async function remove(id) {
  const visitId = parseObjectId(id)
  const visit = await SiteVisit.findById(visitId)
  if (!visit) throw new ApiError(404, 'SITE_VISIT_NOT_FOUND', 'Site visit was not found.')
  if (await FollowUp.exists({ siteVisit: visitId })) {
    throw new ApiError(409, 'SITE_VISIT_HAS_RELATED_DATA', 'Site visit has related follow-ups and cannot be deleted.')
  }
  await visit.deleteOne()
  return { id: visitId }
}

module.exports = { list, getById, create, update, remove }
