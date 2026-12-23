const path = require('node:path')
const dotenv = require('dotenv')

dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const errors = []
const nodeEnv = process.env.NODE_ENV || 'development'
if (!['development', 'test', 'production'].includes(nodeEnv)) {
  errors.push('NODE_ENV must be development, test, or production')
}

const mongodbUri = process.env.MONGODB_URI?.trim()
if (!mongodbUri && nodeEnv !== 'test') {
  errors.push('MONGODB_URI is required')
} else if (!/^mongodb(?:\+srv)?:\/\/.+/i.test(mongodbUri)) {
  errors.push('MONGODB_URI must use mongodb:// or mongodb+srv://')
}

const port = Number(process.env.PORT || 5000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  errors.push('PORT must be an integer between 1 and 65535')
}

function parseOrigins(value) {
  if (!value?.trim()) return []

  return value.split(',').map((item) => {
    const origin = item.trim()
    let parsed
    try {
      parsed = new URL(origin)
    } catch {
      errors.push('CORS_ORIGINS must be a comma-separated list of valid origins')
      return null
    }

    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
      errors.push('CORS_ORIGINS entries must be scheme + host origins without paths')
      return null
    }
    if (nodeEnv === 'production' && parsed.protocol !== 'https:') {
      errors.push('CORS_ORIGINS entries must use HTTPS in production')
      return null
    }
    return parsed.origin
  }).filter(Boolean)
}

const configuredOrigins = parseOrigins(process.env.CORS_ORIGINS)
const corsOrigins = configuredOrigins.length > 0
  ? configuredOrigins
  : nodeEnv === 'production'
    ? []
    : ['http://localhost:5173', 'http://127.0.0.1:5173']

if (nodeEnv === 'production' && corsOrigins.length === 0) {
  errors.push('CORS_ORIGINS must be configured in production')
}

function parseTrustProxy(value) {
  if (!value || value.toLowerCase() === 'false') return false
  if (/^\d+$/.test(value)) return Number(value)
  errors.push('TRUST_PROXY must be false or a non-negative proxy hop count')
  return false
}

const trustProxySetting = process.env.TRUST_PROXY?.trim()
const trustProxy = trustProxySetting
  ? parseTrustProxy(trustProxySetting)
  : nodeEnv === 'production'
    ? 1
    : false

const aiProvider = (process.env.AI_PROVIDER || 'none').trim()
if (!/^[a-zA-Z0-9_-]{1,50}$/.test(aiProvider)) {
  errors.push('AI_PROVIDER must be a short provider identifier')
}
const leadIntegrationApiKey = process.env.LEAD_INTEGRATION_API_KEY?.trim() || ''
const resendApiKey = process.env.RESEND_API_KEY?.trim() || ''
const emailFrom = process.env.EMAIL_FROM?.trim() || 'ZameenAi <onboarding@resend.dev>'
const brokerNotificationEmail = process.env.BROKER_NOTIFICATION_EMAIL?.trim() || ''
if (emailFrom && !/^[^<>]+<[^<>\s]+@[^<>\s]+>$|^[^\s@]+@[^\s@]+$/.test(emailFrom)) errors.push('EMAIL_FROM must be an email address or a name plus email address')
if (brokerNotificationEmail && !/^[^\s@]+@[^\s@]+$/.test(brokerNotificationEmail)) errors.push('BROKER_NOTIFICATION_EMAIL must be a valid email address')
const kippsLeadDedupWindowMs = Number(process.env.KIPPS_LEAD_DEDUP_WINDOW_MS || 10 * 60 * 1000)
if (!Number.isInteger(kippsLeadDedupWindowMs) || kippsLeadDedupWindowMs < 1000 || kippsLeadDedupWindowMs > 7 * 24 * 60 * 60 * 1000) {
  errors.push('KIPPS_LEAD_DEDUP_WINDOW_MS must be an integer between 1000 and 604800000')
}
const aiProviderModule = process.env.AI_PROVIDER_MODULE?.trim() || ''
const aiTimeoutMs = Number(process.env.AI_TIMEOUT_MS || 10000)
if (!Number.isInteger(aiTimeoutMs) || aiTimeoutMs < 500 || aiTimeoutMs > 60000) {
  errors.push('AI_TIMEOUT_MS must be an integer between 500 and 60000')
}

if (errors.length > 0) {
  throw new Error(`Invalid environment configuration: ${errors.join('; ')}`)
}

module.exports = Object.freeze({
  nodeEnv,
  port,
  mongodbUri,
  corsOrigins: Object.freeze(corsOrigins),
  trustProxy,
  aiProvider,
  aiProviderModule,
  leadIntegrationApiKey,
  resendApiKey,
  emailFrom,
  brokerNotificationEmail,
  kippsLeadDedupWindowMs,
  aiApiKey: process.env.AI_API_KEY || '',
  aiModel: process.env.AI_MODEL || '',
  aiBaseUrl: process.env.AI_BASE_URL || '',
  aiTimeoutMs,
  isProduction: nodeEnv === 'production',
})

