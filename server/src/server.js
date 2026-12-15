const http = require('node:http')
const mongoose = require('mongoose')
const app = require('./app')
const config = require('./config/env')
const connectDatabase = require('./config/database')

async function startServer() {
  try {
    await connectDatabase()
  } catch (error) {
    if (error && typeof error === 'object') error.startupStage = 'MongoDB connection'
    throw error
  }
  const server = http.createServer(app)

  await new Promise((resolve, reject) => {
    const onError = (error) => {
      if (error && typeof error === 'object') error.startupStage = 'HTTP server listener'
      reject(error)
    }
    server.once('error', onError)
    server.listen(config.port, '0.0.0.0', () => {
      server.removeListener('error', onError)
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
  const stage = error?.startupStage || 'Server startup'
  const guidance = stage === 'MongoDB connection'
    ? 'Check MONGODB_URI, MongoDB Atlas network access, and database-user permissions. The connection string is not logged.'
    : error?.code === 'EADDRINUSE'
      ? `Port ${config.port} is already in use. Stop the owning service or configure a different PORT.`
      : 'Check the deployment environment and server configuration.'
  console.error(`[startup] ${stage} failed. ${guidance}`, {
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

