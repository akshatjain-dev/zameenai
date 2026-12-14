const asyncHandler = require('../utils/async-handler')
const { sendItem, sendPage } = require('../utils/responses')
const visits = require('../services/site-visits.service')

const list = asyncHandler(async (req, res) => {
  const result = await visits.list(req.query)
  return sendPage(res, result.data, result.pagination)
})
const getById = asyncHandler(async (req, res) => sendItem(res, await visits.getById(req.params.id)))
const create = asyncHandler(async (req, res) => sendItem(res, await visits.create(req.body), 201))
const update = asyncHandler(async (req, res) => sendItem(res, await visits.update(req.params.id, req.body)))
const remove = asyncHandler(async (req, res) => sendItem(res, await visits.remove(req.params.id)))

module.exports = { list, getById, create, update, remove }
