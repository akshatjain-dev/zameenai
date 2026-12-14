const express = require('express')
const controller = require('../controllers/ai.controller')

const router = express.Router()
router.post('/chat', controller.chat)
router.post('/qualify-lead', controller.qualifyLead)
router.post('/recommend-properties', controller.recommendProperties)
router.post('/book-site-visit', controller.bookSiteVisit)
router.post('/handoff', controller.handoff)

module.exports = router
