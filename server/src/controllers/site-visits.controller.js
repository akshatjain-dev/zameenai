const asyncHandler = require('../utils/async-handler')
const { sendItem, sendPage } = require('../utils/responses')
const visits = require('../services/site-visits.service')
const ApiError = require('../utils/api-error')
const { assertAllowedFields } = require('../utils/request')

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
  return sendItem(res, result, 201)
})
const update = asyncHandler(async (req, res) => sendItem(res, await visits.update(req.params.id, req.body)))
const remove = asyncHandler(async (req, res) => sendItem(res, await visits.remove(req.params.id)))

module.exports = { list, getById, create, createKippsRequest, update, remove }
