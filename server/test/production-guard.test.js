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

test('Production blocks direct lead writes and management APIs while keeping integration writes authenticated', async () => {
  const disabledVisits = await fetch(`${baseUrl}/api/site-visits`, { method: 'POST' })
  assert.equal(disabledVisits.status, 503)
  assert.equal((await disabledVisits.json()).error.code, 'API_DISABLED')

  const unauthenticatedKippsVisit = await fetch(`${baseUrl}/api/integrations/kipps/site-visits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
  assert.equal(unauthenticatedKippsVisit.status, 503)
  assert.equal((await unauthenticatedKippsVisit.json()).error.code, 'INTEGRATION_DISABLED')

  const leads = await fetch(`${baseUrl}/api/leads`)
  const payload = await leads.json()
  assert.equal(leads.status, 503)
  assert.equal(payload.error.code, 'API_DISABLED')

  const publicLead = await fetch(`${baseUrl}/api/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Public test', phone: '+91 98765 43210' }),
  })
  assert.equal(publicLead.status, 503)
  assert.equal(await Lead.countDocuments({ phone: '+91 98765 43210' }), 0)

  const unauthenticatedIntegrationLead = await fetch(`${baseUrl}/api/integrations/kipps/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'production-guard-key-0001' },
    body: JSON.stringify({}),
  })
  assert.equal(unauthenticatedIntegrationLead.status, 503)

  const dashboard = await fetch(`${baseUrl}/api/dashboard/stats`)
  assert.equal(dashboard.status, 503)

  const siteVisits = await fetch(`${baseUrl}/api/site-visits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
  assert.equal(siteVisits.status, 503)

  const followUps = await fetch(`${baseUrl}/api/follow-ups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
  assert.equal(followUps.status, 503)

  const unauthenticatedHandoff = await fetch(`${baseUrl}/api/ai/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Customer requested a broker.' }),
  })
  assert.equal(unauthenticatedHandoff.status, 400)

  const unauthenticatedSiteVisit = await fetch(`${baseUrl}/api/ai/book-site-visit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ propertyRef: 'JA-100', visitDate: '2030-06-10', visitTime: '14:30' }),
  })
  assert.equal(unauthenticatedSiteVisit.status, 400)

  const aiChat = await fetch(`${baseUrl}/api/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'My name is Production test and my phone number is +91 98765 43210.' }),
  })
  assert.equal(aiChat.status, 200)
  const aiPayload = await aiChat.json()
  assert.ok(aiPayload.data.sessionToken)
  assert.ok(await Conversation.exists({ _id: aiPayload.data.conversationId }))
  assert.equal(await Lead.countDocuments({ phone: '+91 98765 43210' }), 0)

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
