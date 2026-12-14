const asyncHandler = require('../utils/async-handler')
const { sendItem } = require('../utils/responses')
const { createAiOrchestrator } = require('../ai/orchestrator')

const ai = createAiOrchestrator()

const chat = asyncHandler(async (req, res) => sendItem(res, await ai.chat(req.body)))
const qualifyLead = asyncHandler(async (req, res) => sendItem(res, await ai.qualifyLead(req.body)))
const recommendProperties = asyncHandler(async (req, res) => sendItem(res, await ai.recommendProperties(req.body)))
const bookSiteVisit = asyncHandler(async (req, res) => {
  const result = await ai.bookSiteVisit(req.body)
  return sendItem(res, result, result.created ? 201 : 200)
})
const handoff = asyncHandler(async (req, res) => sendItem(res, await ai.handoff(req.body), 201))

module.exports = { chat, qualifyLead, recommendProperties, bookSiteVisit, handoff }
