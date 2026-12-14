const config = require('../../config/env')
const { loadProvider } = require('../providers/provider-loader')

function createLlmService({ provider = loadProvider(), timeoutMs = config.aiTimeoutMs } = {}) {
  return {
    isConfigured: Boolean(provider),
    async generateText({ systemPrompt, messages }) {
      if (!provider) return null
      const controller = new AbortController()
      let timeout
      try {
        return await Promise.race([
          Promise.resolve(provider.generateText({
            systemPrompt,
            messages,
            model: config.aiModel || undefined,
            apiKey: config.aiApiKey || undefined,
            baseUrl: config.aiBaseUrl || undefined,
            signal: controller.signal,
          })),
          new Promise((_, reject) => {
            timeout = setTimeout(() => {
              const error = new Error('AI provider request timed out.')
              error.code = 'AI_TIMEOUT'
              reject(error)
              controller.abort()
            }, timeoutMs)
          }),
        ])
      } finally {
        clearTimeout(timeout)
      }
    },
  }
}

module.exports = { createLlmService }
