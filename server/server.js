// Compatibility entry point; the application now lives under src/.
const server = require('./src/server')

if (require.main === module) {
  server.startServer().catch(server.reportStartupFailure)
}

module.exports = server
