const path = require('node:path')
const config = require('../../config/env')

function loadProvider({ modulePath = config.aiProviderModule, providerName = config.aiProvider } = {}) {
  if (!modulePath || providerName === 'none') return null
  const resolvedPath = path.isAbsolute(modulePath) ? modulePath : path.resolve(process.cwd(), modulePath)
  // Provider code is explicitly installed and configured by the server operator.
  const loaded = require(resolvedPath)
  const createProvider = loaded.createProvider || loaded.default || loaded
  const provider = typeof createProvider === 'function'
    ? createProvider({
      name: providerName,
      apiKey: config.aiApiKey,
      model: config.aiModel,
      baseUrl: config.aiBaseUrl,
    })
    : createProvider
  if (!provider || typeof provider.generateText !== 'function') {
    throw new Error('Configured AI provider module must export generateText() or createProvider().')
  }
  return provider
}

module.exports = { loadProvider }
