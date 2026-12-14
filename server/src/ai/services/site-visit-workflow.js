const Property = require('../../models/Property')
const siteVisits = require('../../services/site-visits.service')
const ApiError = require('../../utils/api-error')

async function findPublishedProperty({ propertyId, referenceCode }) {
  const property = propertyId
    ? await Property.findOne({ _id: propertyId, isPublished: true, availability: 'Available' }).select('+referenceCode').lean()
    : referenceCode
      ? await Property.findOne({ referenceCode: referenceCode.toUpperCase(), isPublished: true, availability: 'Available' }).lean()
      : null
  return property
}

function missingVisitFields(requirements, lead, property) {
  const missing = []
  if (!property) missing.push('property')
  if (!requirements.visitDate) missing.push('date')
  if (!requirements.visitTime) missing.push('time')
  if (!lead) missing.push('phone')
  return missing
}

async function createVisit({ requirements, lead, property, timeZone = 'Asia/Kolkata', create = siteVisits.create }) {
  const missing = missingVisitFields(requirements, lead, property)
  if (missing.length) return { created: false, missing }
  const visit = await create({
    lead: lead._id.toString(),
    property: property._id.toString(),
    visitDate: requirements.visitDate,
    visitTime: requirements.visitTime,
    timeZone,
    bookingStatus: 'Requested',
  })
  return { created: true, visit, property }
}

function validateVisitDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, 'INVALID_VISIT_DATE', 'visitDate must use YYYY-MM-DD format.')
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, 'INVALID_VISIT_DATE', 'visitDate must be a valid calendar date.')
  }
  return value
}

function validateVisitTime(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new ApiError(400, 'INVALID_VISIT_TIME', 'visitTime must use 24-hour HH:mm format.')
  }
  return value
}

module.exports = { findPublishedProperty, missingVisitFields, createVisit, validateVisitDate, validateVisitTime }
