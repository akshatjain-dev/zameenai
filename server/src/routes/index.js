const express = require('express')
const healthRoutes = require('./health.routes')
const leadsRoutes = require('./leads.routes')
const propertiesRoutes = require('./properties.routes')
const siteVisitsRoutes = require('./site-visits.routes')
const conversationsRoutes = require('./conversations.routes')
const followUpsRoutes = require('./follow-ups.routes')
const developmentOnly = require('../middleware/development-only')
const requireLeadIntegrationKey = require('../middleware/require-lead-integration-key')
const dashboardController = require('../controllers/dashboard.controller')
const leadsController = require('../controllers/leads.controller')
const propertiesController = require('../controllers/properties.controller')
const kippsPropertySearchController = require('../controllers/kipps-property-search.controller')
const siteVisitsController = require('../controllers/site-visits.controller')
const aiRoutes = require('./ai.routes')
const aiRateLimit = require('../middleware/ai-rate-limit')

const router = express.Router()
router.use('/', healthRoutes)
// Customer lead writes require server-side integration authentication.
router.get('/properties', propertiesController.listPublic)
router.get('/properties/search/match', propertiesController.match)
router.get(
  '/integrations/kipps/properties/search',
  kippsPropertySearchController.traceSearch,
  requireLeadIntegrationKey,
  kippsPropertySearchController.search,
)
router.post('/integrations/kipps/leads', requireLeadIntegrationKey, leadsController.createKippsIntegration)
router.post('/integrations/kipps/site-visits', requireLeadIntegrationKey, siteVisitsController.createKippsRequest)
router.post('/integrations/kipps/site-visits/email-retries', requireLeadIntegrationKey, siteVisitsController.retryKippsSiteVisitEmails)
router.post('/integrations/website/leads', requireLeadIntegrationKey, leadsController.createWebsiteIntegration)
router.use('/ai', aiRateLimit, aiRoutes)
router.use('/leads', developmentOnly, leadsRoutes)
router.use('/properties', developmentOnly, propertiesRoutes)
router.use('/site-visits', developmentOnly, siteVisitsRoutes)
router.use('/conversations', developmentOnly, conversationsRoutes)
router.use('/follow-ups', developmentOnly, followUpsRoutes)
router.get('/dashboard/stats', developmentOnly, dashboardController.stats)

module.exports = router

