const asyncHandler = require('../utils/async-handler')
const { sendItem } = require('../utils/responses')
const dashboard = require('../services/dashboard.service')

const stats = asyncHandler(async (_req, res) => sendItem(res, await dashboard.getStats()))

module.exports = { stats }
