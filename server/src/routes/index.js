const express = require('express')
const healthRoutes = require('./health.routes')
const leadsRoutes = require('./leads.routes')
const propertiesRoutes = require('./properties.routes')
const siteVisitsRoutes = require('./site-visits.routes')
const conversationsRoutes = require('./conversations.routes')
const followUpsRoutes = require('./follow-ups.routes')
const developmentOnly = require('../middleware/development-only')
const dashboardController = require('../controllers/dashboard.controller')
const leadsController = require('../controllers/leads.controller')
const propertiesController = require('../controllers/properties.controller')
const aiRoutes = require('./ai.routes')
const aiRateLimit = require('../middleware/ai-rate-limit')

const router = express.Router()
router.use('/', healthRoutes)
// Public customer flows. Lead creation is rate-limited by the API middleware;
// property browsing only returns explicitly published listings.
router.post('/leads', leadsController.create)
router.get('/properties', propertiesController.listPublic)
router.get('/properties/search/match', propertiesController.match)
router.use('/ai', aiRateLimit, aiRoutes)
router.use('/leads', developmentOnly, leadsRoutes)
router.use('/properties', developmentOnly, propertiesRoutes)
router.use('/site-visits', developmentOnly, siteVisitsRoutes)
router.use('/conversations', developmentOnly, conversationsRoutes)
router.use('/follow-ups', developmentOnly, followUpsRoutes)
router.get('/dashboard/stats', developmentOnly, dashboardController.stats)

module.exports = router

