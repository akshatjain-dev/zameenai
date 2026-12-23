const http = require('node:http')
const mongoose = require('mongoose')
const app = require('./app')
const config = require('./config/env')
const connectDatabase = require('./config/database')
const KippsLeadDeduplication = require('./models/KippsLeadDeduplication')
const SiteVisitEmailOutbox = require('./models/SiteVisitEmailOutbox')

async function startServer({
  connect = connectDatabase,
  initializeIndexes = () => Promise.all([KippsLeadDeduplication.init(), SiteVisitEmailOutbox.init()]),
  createServer = () => http.createServer(app),
  port = config.port,
  host = '0.0.0.0',
  processRef = process,
} = {}) {
  try {
    await connect()
  } catch (error) {
    if (error && typeof error === 'object') error.startupStage = 'MongoDB connection'
    throw error
  }

  try {
    await initializeIndexes()
  } catch (error) {
    if (error && typeof error === 'object') error.startupStage = 'MongoDB index initialization'
    throw error
  }

  const server = createServer()

  await new Promise((resolve, reject) => {
    const onError = (error) => {
      if (error && typeof error === 'object') error.startupStage = 'HTTP server listener'
      reject(error)
    }
    server.once('error', onError)
    server.listen(port, host, () => {
      server.removeListener('error', onError)
      resolve()
    })
  })

  console.log(`ZameenAi server listening on port ${port}`)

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

  processRef.once('SIGINT', () => shutdown('SIGINT'))
  processRef.once('SIGTERM', () => shutdown('SIGTERM'))
  return server
}

async function reportStartupFailure(error) {
  const stage = error?.startupStage || 'Server startup'
  const guidance = stage === 'MongoDB connection'
    ? 'Check MONGODB_URI, MongoDB Atlas network access, and database-user permissions. The connection string is not logged.'
    : stage === 'MongoDB index initialization'
      ? 'Check MongoDB index definitions, existing duplicate reservation data, and database-user index permissions. Error details and credentials are not logged.'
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

