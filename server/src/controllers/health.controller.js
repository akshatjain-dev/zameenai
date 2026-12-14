const mongoose = require('mongoose')

function getHealth(_req, res) {
  const databaseConnected = mongoose.connection.readyState === 1
  const statusCode = databaseConnected ? 200 : 503

  return res.status(statusCode).json({
    status: databaseConnected ? 'ok' : 'unavailable',
    database: databaseConnected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  })
}

module.exports = { getHealth }

