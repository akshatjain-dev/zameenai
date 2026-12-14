process.env.NODE_ENV = 'test'

const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const Lead = require('../src/models/Lead')
const Property = require('../src/models/Property')
const SiteVisit = require('../src/models/SiteVisit')
const Conversation = require('../src/models/Conversation')
const FollowUp = require('../src/models/FollowUp')

const models = [Lead, Property, SiteVisit, Conversation, FollowUp]
let mongo
let server
let baseUrl

function dateAfter(days) {
  const value = new Date()
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

function leadBody(overrides = {}) {
  return {
    name: 'Asha Sharma',
    phone: '+91 98765 43210',
    email: 'asha@example.com',
    budget: { min: 3000000, max: 4500000 },
    preferredLocation: 'Vaishali Nagar, Jaipur',
    propertyType: 'Apartment',
    bhk: 2,
    purpose: 'Buy',
    source: 'Website',
    status: 'New',
    ...overrides,
  }
}

function propertyBody(overrides = {}) {
  return {
    referenceCode: `ZAI-${Math.random().toString(36).slice(2, 10)}`,
    title: 'Two bedroom apartment',
    description: 'A test listing used only in the isolated test database.',
    price: 3900000,
    currency: 'INR',
    location: { locality: 'Vaishali Nagar', city: 'Jaipur', state: 'Rajasthan' },
    bhk: 2,
    propertyType: 'Apartment',
    availability: 'Available',
    isPublished: true,
    ...overrides,
  }
}

async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const payload = await response.json()
  return { status: response.status, payload }
}

async function createLead(overrides = {}) {
  const response = await api('/api/leads', { method: 'POST', body: leadBody(overrides) })
  assert.equal(response.status, 201)
  return response.payload.data
}

async function createProperty(overrides = {}) {
  const response = await api('/api/properties', { method: 'POST', body: propertyBody(overrides) })
  assert.equal(response.status, 201)
  return response.payload.data
}

async function createVisit(lead, property, overrides = {}) {
  const response = await api('/api/site-visits', {
    method: 'POST',
    body: {
      lead: lead._id,
      property: property._id,
      visitDate: dateAfter(2),
      visitTime: '14:30',
      timeZone: 'Asia/Kolkata',
      ...overrides,
    },
  })
  return response
}

test.before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri(), { dbName: 'zameenai_phase3_test' })
  await Promise.all(models.map((model) => model.createIndexes()))
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

test.beforeEach(async () => {
  await Promise.all(models.map((model) => model.deleteMany({})))
})

test.after(async () => {
  if (server) {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

test('Lead APIs create, search, filter, paginate, retrieve, update, and delete', async () => {
  const first = await createLead({ phone: '+91 98765 43210' })
  await createLead({
    name: 'Rahul Mehta',
    phone: '+91 91234 56789',
    preferredLocation: 'Mansarovar, Jaipur',
    source: 'Manual',
    status: 'Qualified',
    budget: { min: 2000000, max: 3000000 },
    bhk: 1,
  })

  const search = await api('/api/leads?q=98765&status=New&source=Website')
  assert.equal(search.status, 200)
  assert.equal(search.payload.data.length, 1)
  assert.equal(search.payload.data[0]._id, first._id)
  const nameSearch = await api('/api/leads?q=Rahul&propertyType=Apartment&bhk=1&purpose=Buy')
  assert.equal(nameSearch.payload.data.length, 1)
  assert.equal(nameSearch.payload.data[0].name, 'Rahul Mehta')
  const page = await api('/api/leads?preferredLocation=Jaipur&budgetMin=2500000&page=1&limit=1&sortBy=name&sortOrder=asc')
  assert.equal(page.payload.meta.pagination.total, 2)
  assert.equal(page.payload.meta.pagination.pages, 2)
  assert.equal(page.payload.data.length, 1)

  const detail = await api(`/api/leads/${first._id}`)
  assert.equal(detail.status, 200)
  assert.equal(detail.payload.data.phone, first.phone)
  const update = await api(`/api/leads/${first._id}`, {
    method: 'PATCH',
    body: { notes: 'Call after work', budget: { min: 3200000 } },
  })
  assert.equal(update.status, 200)
  assert.equal(update.payload.data.budget.min, 3200000)
  assert.equal(update.payload.data.budget.max, 4500000)

  const invalid = await api('/api/leads', { method: 'POST', body: leadBody({ phone: 'not a phone' }) })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.payload.error.code, 'VALIDATION_ERROR')
  const massAssignment = await api(`/api/leads/${first._id}`, {
    method: 'PATCH',
    body: { createdAt: '2000-01-01T00:00:00.000Z' },
  })
  assert.equal(massAssignment.status, 400)
  assert.equal((await api('/api/leads/not-an-object-id')).status, 400)
  assert.equal((await api(`/api/leads/${new mongoose.Types.ObjectId()}`)).status, 404)

  const removed = await api(`/api/leads/${first._id}`, { method: 'DELETE' })
  assert.equal(removed.status, 200)
  assert.equal(removed.payload.data.id, first._id)
  assert.equal((await api(`/api/leads/${first._id}`)).status, 404)
})

test('Property APIs filter and search, preserve nested fields on patch, match by relevance, and delete', async () => {
  const bestMatch = await createProperty({ referenceCode: 'JA-100', price: 3800000 })
  const secondMatch = await createProperty({
    referenceCode: 'JA-101',
    title: 'Another two bedroom apartment',
    price: 4100000,
    location: { locality: 'Vaishali Nagar Extension', city: 'Jaipur', state: 'Rajasthan' },
  })
  const unavailable = await createProperty({ referenceCode: 'JA-102', availability: 'Sold' })

  const filtered = await api('/api/properties?city=Jaipur&minPrice=3500000&maxPrice=4200000&propertyType=Apartment&page=1&limit=1')
  assert.equal(filtered.status, 200)
  assert.equal(filtered.payload.meta.pagination.total, 3)
  assert.equal(filtered.payload.data.length, 1)
  const byReference = await api('/api/properties?referenceCode=ja-100')
  assert.equal(byReference.payload.data[0]._id, bestMatch._id)

  const match = await api('/api/properties/search/match?budgetMin=3500000&budgetMax=4200000&preferredLocation=Vaishali%20Nagar&bhk=2&propertyType=Apartment')
  assert.equal(match.status, 200)
  assert.deepEqual(match.payload.data.map((item) => item._id), [bestMatch._id, secondMatch._id])
  assert.ok(match.payload.data.every((item) => item.availability === 'Available'))
  assert.ok(!match.payload.data.some((item) => item._id === unavailable._id))
  const noFilters = await api('/api/properties/search/match')
  assert.equal(noFilters.payload.meta.pagination.total, 2)
  const requestedUnavailable = await api('/api/properties/search/match?availability=Sold')
  assert.equal(requestedUnavailable.payload.data.length, 0)

  const detail = await api(`/api/properties/${bestMatch._id}`)
  assert.equal(detail.status, 200)
  const update = await api(`/api/properties/${bestMatch._id}`, {
    method: 'PATCH',
    body: { location: { city: 'Jodhpur' }, price: 4000000 },
  })
  assert.equal(update.status, 200)
  assert.equal(update.payload.data.location.locality, 'Vaishali Nagar')
  assert.equal(update.payload.data.location.city, 'Jodhpur')
  assert.equal(update.payload.data.price, 4000000)

  const invalid = await api('/api/properties', { method: 'POST', body: propertyBody({ price: -1 }) })
  assert.equal(invalid.status, 400)
  assert.equal((await api('/api/properties/not-an-object-id')).status, 400)
  assert.equal((await api(`/api/properties/${new mongoose.Types.ObjectId()}`)).status, 404)
  const removed = await api(`/api/properties/${unavailable._id}`, { method: 'DELETE' })
  assert.equal(removed.status, 200)
  assert.equal((await api(`/api/properties/${unavailable._id}`)).status, 404)
})

test('Public property browsing only returns explicitly published listings', async () => {
  const visible = await createProperty({ referenceCode: 'PUB-100', isPublished: true })
  const hidden = await createProperty({ referenceCode: 'PRV-100', isPublished: false })
  const response = await api('/api/properties?city=Jaipur')
  assert.equal(response.status, 200)
  assert.deepEqual(response.payload.data.map((property) => property._id), [visible._id])
  assert.equal((await Property.findById(hidden._id)).isPublished, false)
})

test('SiteVisit APIs reject past/duplicate bookings, filter, update, and delete visits', async () => {
  const lead = await createLead()
  const property = await createProperty()
  const created = await createVisit(lead, property)
  assert.equal(created.status, 201)

  const duplicate = await createVisit(lead, property)
  assert.equal(duplicate.status, 409)
  assert.equal(duplicate.payload.error.code, 'DUPLICATE_SITE_VISIT')
  const cancelled = await api(`/api/site-visits/${created.payload.data._id}`, {
    method: 'PATCH',
    body: { bookingStatus: 'Cancelled' },
  })
  assert.equal(cancelled.status, 200)
  const rebooked = await createVisit(lead, property)
  assert.equal(rebooked.status, 201)
  const pastDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  const past = await createVisit(lead, property, { visitDate: pastDate, visitTime: '23:59' })
  assert.equal(past.status, 400)
  const invalidZone = await createVisit(lead, property, { timeZone: 'Not/AZone' })
  assert.equal(invalidZone.status, 400)

  const filtered = await api(`/api/site-visits?leadId=${lead._id}&status=Requested&page=1&limit=1`)
  assert.equal(filtered.payload.meta.pagination.total, 1)
  const byDate = await api(`/api/site-visits?from=${rebooked.payload.data.visitDate.slice(0, 10)}&to=${rebooked.payload.data.visitDate.slice(0, 10)}`)
  assert.equal(byDate.payload.meta.pagination.total, 2)
  const detail = await api(`/api/site-visits/${rebooked.payload.data._id}`)
  assert.equal(detail.status, 200)
  const update = await api(`/api/site-visits/${rebooked.payload.data._id}`, {
    method: 'PATCH',
    body: { bookingStatus: 'Confirmed', notes: 'Broker confirmed' },
  })
  assert.equal(update.status, 200)
  assert.equal(update.payload.data.bookingStatus, 'Confirmed')

  const removed = await api(`/api/site-visits/${rebooked.payload.data._id}`, { method: 'DELETE' })
  assert.equal(removed.status, 200)
  assert.equal((await api('/api/site-visits/not-an-object-id')).status, 400)
  assert.equal((await api(`/api/site-visits/${rebooked.payload.data._id}`)).status, 404)
})

test('Conversation APIs retain message history and reject duplicate external message IDs', async () => {
  const lead = await createLead()
  const property = await createProperty()
  const created = await api('/api/conversations', {
    method: 'POST',
    body: {
      lead: lead._id,
      property: property._id,
      channel: 'WhatsApp',
      externalConversationId: 'thread-100',
      messages: [{
        direction: 'Inbound',
        sender: 'Customer',
        content: 'I need a two bedroom home.',
        externalMessageId: 'message-100',
      }],
    },
  })
  assert.equal(created.status, 201)
  const conversation = created.payload.data
  assert.equal(conversation.messages.length, 1)

  const duplicate = await api('/api/conversations', {
    method: 'POST',
    body: { lead: lead._id, channel: 'WhatsApp', messages: [{ direction: 'Inbound', sender: 'Customer', content: 'Duplicate', externalMessageId: 'message-100' }] },
  })
  assert.equal(duplicate.status, 409)
  const list = await api(`/api/conversations?leadId=${lead._id}&channel=WhatsApp`)
  assert.equal(list.payload.data.length, 1)
  assert.equal(Object.hasOwn(list.payload.data[0], 'messages'), false)
  const detail = await api(`/api/conversations/${conversation._id}`)
  assert.equal(detail.payload.data.messages[0].content, 'I need a two bedroom home.')

  const message = await api(`/api/conversations/${conversation._id}/messages`, {
    method: 'POST',
    body: { direction: 'Outbound', sender: 'Assistant', content: 'Which area do you prefer?', externalMessageId: 'message-101' },
  })
  assert.equal(message.status, 201)
  assert.equal(message.payload.data.messages.length, 2)
  const duplicateMessage = await api(`/api/conversations/${conversation._id}/messages`, {
    method: 'POST',
    body: { direction: 'Outbound', sender: 'Assistant', content: 'Repeated ID', externalMessageId: 'message-100' },
  })
  assert.equal(duplicateMessage.status, 409)
  const invalid = await api('/api/conversations', { method: 'POST', body: { lead: lead._id, channel: 'SMS' } })
  assert.equal(invalid.status, 400)
  assert.equal((await api('/api/conversations/not-an-object-id')).status, 400)
})

test('FollowUp APIs filter overdue work, track completion, validate links, and delete', async () => {
  const lead = await createLead()
  const property = await createProperty()
  const visit = (await createVisit(lead, property)).payload.data
  const conversation = (await api('/api/conversations', {
    method: 'POST',
    body: { lead: lead._id, property: property._id, channel: 'Website' },
  })).payload.data

  const pending = await api('/api/follow-ups', {
    method: 'POST',
    body: {
      lead: lead._id,
      conversation: conversation._id,
      property: property._id,
      siteVisit: visit._id,
      type: 'Call',
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      priority: 'High',
    },
  })
  assert.equal(pending.status, 201)
  const overdue = await api('/api/follow-ups', {
    method: 'POST',
    body: { lead: lead._id, type: 'Email', scheduledAt: new Date(Date.now() - 86400000).toISOString() },
  })
  assert.equal(overdue.status, 201)
  const overdueList = await api('/api/follow-ups?status=Overdue')
  assert.equal(overdueList.payload.data.length, 1)
  assert.equal(overdueList.payload.data[0]._id, overdue.payload.data._id)
  const filtered = await api(`/api/follow-ups?leadId=${lead._id}&priority=High&status=Pending&page=1&limit=1`)
  assert.equal(filtered.payload.meta.pagination.total, 1)
  assert.equal(filtered.payload.data.length, 1)

  const detail = await api(`/api/follow-ups/${pending.payload.data._id}`)
  assert.equal(detail.status, 200)
  const completed = await api(`/api/follow-ups/${pending.payload.data._id}`, {
    method: 'PATCH',
    body: { status: 'Completed' },
  })
  assert.equal(completed.status, 200)
  assert.ok(completed.payload.data.completedAt)

  const blockedVisitDelete = await api(`/api/site-visits/${visit._id}`, { method: 'DELETE' })
  assert.equal(blockedVisitDelete.status, 409)
  const removed = await api(`/api/follow-ups/${overdue.payload.data._id}`, { method: 'DELETE' })
  assert.equal(removed.status, 200)
  const mismatch = await api('/api/follow-ups', {
    method: 'POST',
    body: { lead: new mongoose.Types.ObjectId().toString(), conversation: conversation._id, type: 'Call', scheduledAt: new Date().toISOString() },
  })
  assert.equal(mismatch.status, 404)
  assert.equal((await api('/api/follow-ups/not-an-object-id')).status, 400)
})

test('Dashboard returns aggregate operational counts', async () => {
  const newLead = await createLead()
  const qualified = await createLead({ name: 'Qualified Lead', phone: '+91 91234 56789', status: 'Qualified' })
  await createLead({ name: 'Converted Lead', phone: '+91 90000 12345', status: 'Converted' })
  const available = await createProperty()
  await createProperty({ referenceCode: `SOLD-${Math.random().toString(36).slice(2, 8)}`, availability: 'Sold' })
  await createVisit(newLead, available)
  await api('/api/follow-ups', {
    method: 'POST',
    body: { lead: qualified._id, type: 'Call', scheduledAt: new Date(Date.now() + 86400000).toISOString() },
  })
  await api('/api/follow-ups', {
    method: 'POST',
    body: { lead: qualified._id, type: 'Email', status: 'Completed', scheduledAt: new Date().toISOString() },
  })

  const stats = await api('/api/dashboard/stats')
  assert.equal(stats.status, 200)
  assert.deepEqual(stats.payload.data, {
    totalLeads: 3,
    newLeads: 1,
    qualifiedLeads: 1,
    convertedLeads: 1,
    totalProperties: 2,
    availableProperties: 1,
    upcomingSiteVisits: 1,
    pendingFollowUps: 1,
    completedFollowUps: 1,
  })
})
