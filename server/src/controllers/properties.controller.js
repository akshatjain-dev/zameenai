const asyncHandler = require('../utils/async-handler')
const { sendItem, sendPage } = require('../utils/responses')
const properties = require('../services/properties.service')

const list = asyncHandler(async (req, res) => {
  const result = await properties.list(req.query)
  return sendPage(res, result.data, result.pagination)
})
const listPublic = asyncHandler(async (req, res) => {
  const result = await properties.listPublic(req.query)
  return sendPage(res, result.data, result.pagination)
})
const getById = asyncHandler(async (req, res) => sendItem(res, await properties.getById(req.params.id)))
const create = asyncHandler(async (req, res) => sendItem(res, await properties.create(req.body), 201))
const update = asyncHandler(async (req, res) => sendItem(res, await properties.update(req.params.id, req.body)))
const remove = asyncHandler(async (req, res) => sendItem(res, await properties.remove(req.params.id)))
const match = asyncHandler(async (req, res) => {
  const result = await properties.match(req.query)
  return sendPage(res, result.data, result.pagination)
})

module.exports = { list, listPublic, getById, create, update, remove, match }
