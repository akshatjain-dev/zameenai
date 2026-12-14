const asyncHandler = require('../utils/async-handler')
const { sendItem, sendPage } = require('../utils/responses')
const followUps = require('../services/follow-ups.service')

const list = asyncHandler(async (req, res) => {
  const result = await followUps.list(req.query)
  return sendPage(res, result.data, result.pagination)
})
const getById = asyncHandler(async (req, res) => sendItem(res, await followUps.getById(req.params.id)))
const create = asyncHandler(async (req, res) => sendItem(res, await followUps.create(req.body), 201))
const update = asyncHandler(async (req, res) => sendItem(res, await followUps.update(req.params.id, req.body)))
const remove = asyncHandler(async (req, res) => sendItem(res, await followUps.remove(req.params.id)))

module.exports = { list, getById, create, update, remove }
