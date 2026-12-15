process.env.NODE_ENV = 'production'
process.env.CORS_ORIGINS = 'https://public.example'
process.env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/zameenai_production_guard_test'

const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const Lead = require('../src/models/Lead')
const Property = require('../src/models/Property')
const Conversation = require('../src/models/Conversation')

let server
let baseUrl
let mongo

test.before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri(), { dbName: 'zameenai_production_guard_test' })
  await Promise.all([Lead.createIndexes(), Property.createIndexes(), Conversation.createIndexes()])
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

test.after(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  await mongoose.disconnect()
  await mongo.stop()
})

test('Production permits customer inquiry and published listing search, and blocks broker APIs', async () => {
  const leads = await fetch(`${baseUrl}/api/leads`)
  const payload = await leads.json()
  assert.equal(leads.status, 503)
  assert.equal(payload.error.code, 'API_DISABLED')

  const dashboard = await fetch(`${baseUrl}/api/dashboard/stats`)
  assert.equal(dashboard.status, 503)

  const aiChat = await fetch(`${baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Hello, I would like to explore homes.' }),
  })
  assert.equal(aiChat.status, 200)
  const aiPayload = await aiChat.json()
  assert.ok(aiPayload.data.sessionToken)
  assert.ok(await Conversation.exists({ _id: aiPayload.data.conversationId }))

  const inquiry = await fetch(`${baseUrl}/api/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Production test', phone: '+91 98765 43210', source: 'Website' }),
  })
  assert.equal(inquiry.status, 201)
  assert.ok(await Lead.exists({ phone: '+91 98765 43210' }))

  await Property.create([
    { referenceCode: 'PUB-1', title: 'Published home', price: 1000000, location: { locality: 'Area A', city: 'Jaipur', state: 'Rajasthan' }, bhk: 2, propertyType: 'Apartment', isPublished: true },
    { referenceCode: 'PRIVATE-1', title: 'Private home', price: 1000000, location: { locality: 'Area B', city: 'Jaipur', state: 'Rajasthan' }, bhk: 2, propertyType: 'Apartment', isPublished: false },
  ])
  const listings = await fetch(`${baseUrl}/api/properties?city=Jaipur`)
  const listingPayload = await listings.json()
  assert.equal(listings.status, 200)
  assert.deepEqual(listingPayload.data.map(({ referenceCode }) => referenceCode), ['PUB-1'])

  const health = await fetch(`${baseUrl}/api/health`)
  assert.equal(health.status, 200)
  assert.equal((await health.json()).database, 'connected')

  const renderHealth = await fetch(`${baseUrl}/health`)
  assert.equal(renderHealth.status, 200)
  assert.equal((await renderHealth.json()).database, 'connected')
})
