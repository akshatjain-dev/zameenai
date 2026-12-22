const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const config = require('./config/env')
const apiRoutes = require('./routes')
const { getRoot } = require('./controllers/system.controller')
const { getHealth } = require('./controllers/health.controller')
const apiRateLimit = require('./middleware/api-rate-limit')
const notFound = require('./middleware/not-found')
const errorHandler = require('./middleware/error-handler')
const requestDiagnostics = require('./middleware/request-diagnostics')

const app = express()

app.disable('x-powered-by')
if (config.trustProxy !== false) app.set('trust proxy', config.trustProxy)

app.use(requestDiagnostics)
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    if (!origin || config.corsOrigins.includes(origin)) return callback(null, true)
    const error = new Error('Origin is not allowed by CORS')
    error.status = 403
    return callback(error)
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
  maxAge: 600,
}))
app.use(express.json({
  limit: '1mb',
  type(req) {
    if (req.method === 'GET' && req.path === '/api/integrations/kipps/properties/search') return false
    return req.is(['application/json', 'application/*+json'])
  },
}))
app.get('/', getRoot)
app.get('/health', getHealth)
app.use('/api', apiRateLimit, apiRoutes)
app.use(notFound)
app.use(errorHandler)

module.exports = app

