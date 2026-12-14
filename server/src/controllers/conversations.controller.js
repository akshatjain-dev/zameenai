const asyncHandler = require('../utils/async-handler')
const { sendItem, sendPage } = require('../utils/responses')
const conversations = require('../services/conversations.service')

const list = asyncHandler(async (req, res) => {
  const result = await conversations.list(req.query)
  return sendPage(res, result.data, result.pagination)
})
const getById = asyncHandler(async (req, res) => sendItem(res, await conversations.getById(req.params.id)))
const create = asyncHandler(async (req, res) => sendItem(res, await conversations.create(req.body), 201))
const addMessage = asyncHandler(async (req, res) => sendItem(res, await conversations.addMessage(req.params.id, req.body), 201))

module.exports = { list, getById, create, addMessage }
