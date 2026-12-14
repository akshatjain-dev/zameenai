const mongoose = require('mongoose')
const config = require('./env')

async function connectDatabase() {
  await mongoose.connect(config.mongodbUri)
  return mongoose.connection
}

module.exports = connectDatabase

