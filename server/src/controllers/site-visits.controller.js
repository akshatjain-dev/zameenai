const asyncHandler = require('../utils/async-handler')
const { sendItem, sendPage } = require('../utils/responses')
const visits = require('../services/site-visits.service')
const ApiError = require('../utils/api-error')
const { assertAllowedFields } = require('../utils/request')
const siteVisitEmails = require('../services/site-visit-email-outbox.service')

const kippsFields = ['lead', 'property', 'visitDate', 'visitTime', 'timeZone', 'notes']

const list = asyncHandler(async (req, res) => {
  const result = await visits.list(req.query)
  return sendPage(res, result.data, result.pagination)
})
const getById = asyncHandler(async (req, res) => sendItem(res, await visits.getById(req.params.id)))
const create = asyncHandler(async (req, res) => sendItem(res, await visits.create(req.body), 201))
const createKippsRequest = asyncHandler(async (req, res) => {
  assertAllowedFields(req.body, kippsFields)
  if (!req.body || ['lead', 'property', 'visitDate', 'visitTime'].some((field) => req.body[field] === undefined)) {
    throw new ApiError(400, 'INVALID_BODY', 'lead, property, visitDate, and visitTime are required.')
  }
  const result = await visits.create({ ...req.body, bookingStatus: 'Requested' })
  try {
    await siteVisitEmails.sendImmediately(result._id)
  } catch (error) {
    console.error('[site-visit-email] outbox processing failed', { name: error?.name || 'Error' })
  }
  return sendItem(res, result, 201)
})
const retryKippsSiteVisitEmails = asyncHandler(async (req, res) => {
  const limit = req.body?.limit === undefined ? undefined : Number(req.body.limit)
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > siteVisitEmails.MAX_PER_RUN)) {
    throw new ApiError(400, 'INVALID_RETRY_LIMIT', `limit must be an integer from 1 to ${siteVisitEmails.MAX_PER_RUN}.`)
  }
  return res.json({ success: true, data: await siteVisitEmails.retryDue(limit) })
})
const update = asyncHandler(async (req, res) => sendItem(res, await visits.update(req.params.id, req.body)))
const remove = asyncHandler(async (req, res) => sendItem(res, await visits.remove(req.params.id)))

module.exports = { list, getById, create, createKippsRequest, retryKippsSiteVisitEmails, update, remove }
