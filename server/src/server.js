const http = require('node:http')
const mongoose = require('mongoose')
const app = require('./app')
const config = require('./config/env')
const connectDatabase = require('./config/database')

async function startServer() {
  await connectDatabase()
  const server = http.createServer(app)

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(config.port, () => {
      server.removeListener('error', reject)
      resolve()
    })
  })

  console.log(`ZameenAi server listening on port ${config.port}`)

  let shuttingDown = false
  const shutdown = (signal) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`[shutdown] ${signal}`)
    server.close(async (error) => {
      if (error) {
        console.error('[shutdown] HTTP server could not close cleanly')
        process.exitCode = 1
      }
      try {
        await mongoose.disconnect()
      } catch {
        console.error('[shutdown] MongoDB connection could not close cleanly')
        process.exitCode = 1
      }
    })
  }

  process.once('SIGINT', () => shutdown('SIGINT'))
  process.once('SIGTERM', () => shutdown('SIGTERM'))
  return server
}

async function reportStartupFailure(error) {
  console.error('[startup] Server startup failed; check environment configuration and MongoDB connectivity.', {
    name: error?.name || 'Error',
    code: error?.code || undefined,
  })
  await mongoose.disconnect().catch(() => {})
  process.exitCode = 1
}

if (require.main === module) {
  startServer().catch(reportStartupFailure)
}

module.exports = { startServer, reportStartupFailure }

