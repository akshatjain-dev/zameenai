const { rateLimit } = require('express-rate-limit')

const aiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AI_RATE_LIMITED',
      message: 'Too many AI requests. Please try again later.',
    },
  },
})

module.exports = aiRateLimit
