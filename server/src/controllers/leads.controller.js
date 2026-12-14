const asyncHandler = require('../utils/async-handler')
const { sendItem, sendPage } = require('../utils/responses')
const leads = require('../services/leads.service')

const list = asyncHandler(async (req, res) => {
  const result = await leads.list(req.query)
  return sendPage(res, result.data, result.pagination)
})
const getById = asyncHandler(async (req, res) => sendItem(res, await leads.getById(req.params.id)))
const create = asyncHandler(async (req, res) => sendItem(res, await leads.create(req.body), 201))
const update = asyncHandler(async (req, res) => sendItem(res, await leads.update(req.params.id, req.body)))
const remove = asyncHandler(async (req, res) => sendItem(res, await leads.remove(req.params.id)))

module.exports = { list, getById, create, update, remove }
