process.env.NODE_ENV = 'test'

const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const models = [
  require('../src/models/Lead'),
  require('../src/models/Property'),
  require('../src/models/SiteVisit'),
  require('../src/models/Conversation'),
  require('../src/models/FollowUp'),
]
const Conversation = require('../src/models/Conversation')
const SiteVisit = require('../src/models/SiteVisit')
const { extractMessageIntent } = require('../src/ai/services/intent-extractor')
const { evaluateLead } = require('../src/ai/services/lead-qualification')
const { createLlmService } = require('../src/ai/services/llm.service')
const { createAiOrchestrator } = require('../src/ai/orchestrator')

let mongo
let server
let baseUrl

async function request(path, body) {
  const response = await fetch(baseUrl + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: response.status, payload: await response.json() }
}

function home(overrides = {}) {
  return {
    referenceCode: 'ZAI-101',
    title: 'Vaishali Garden Apartment',
    price: 4000000,
    currency: 'INR',
    location: { locality: 'Vaishali Nagar', city: 'Jaipur', state: 'Rajasthan' },
    bhk: 2,
    propertyType: 'Apartment',
    availability: 'Available',
    isPublished: true,
    ...overrides,
  }
}

test('intent extraction recognizes English, Hindi, Hinglish, explicit contact data, and incomplete messages', () => {
  const english = extractMessageIntent('My name is Riya. I need a 2 BHK flat in Jaipur under 40 lakh to buy.')
  assert.equal(english.language, 'en')
  assert.equal(english.requirements.name, 'Riya')
  assert.equal(english.requirements.budget.max, 4000000)
  assert.equal(english.requirements.city, 'Jaipur')
  assert.equal(english.requirements.bhk, 2)
  assert.equal(english.requirements.propertyType, 'Apartment')
  assert.equal(english.requirements.purpose, 'Buy')

  const specificLocation = extractMessageIntent('I want a home in Vaishali Nagar, Jaipur under 40 lakh.')
  assert.equal(specificLocation.requirements.locality, 'Vaishali Nagar')
  assert.equal(specificLocation.requirements.city, 'Jaipur')
  assert.equal(extractMessageIntent('I am exploring options.').requirements.name, undefined)

  const hinglish = extractMessageIntent('Mujhe 2 BHK Jaipur mein 40 lakh tak chahiye')
  assert.equal(hinglish.language, 'hinglish')
  assert.equal(hinglish.requirements.city, 'Jaipur')
  assert.equal(hinglish.requirements.budget.max, 4000000)

  const hindiMessage = '\u092e\u0941\u091d\u0947 \u091c\u092f\u092a\u0941\u0930 \u092e\u0947\u0902 2 BHK \u092b\u094d\u0932\u0948\u091f \u091a\u093e\u0939\u093f\u090f, \u092c\u091c\u091f 40 \u0932\u093e\u0916 \u0924\u0915'
  const hindi = extractMessageIntent(hindiMessage)
  assert.equal(hindi.language, 'hi')
  assert.equal(hindi.requirements.city, '\u091c\u092f\u092a\u0941\u0930')
  assert.equal(hindi.requirements.budget.max, 4000000)
  assert.equal(hindi.requirements.bhk, 2)
  assert.equal(hindi.requirements.propertyType, 'Apartment')
  assert.deepEqual(extractMessageIntent('Hello, I am exploring options.').requirements, {})

  const contact = extractMessageIntent('My name is Asha. Call me at +91 98765 43210 or asha@example.com.')
  assert.equal(contact.requirements.phone, '+91 98765 43210')
  assert.equal(contact.requirements.email, 'asha@example.com')
})

test('lead qualification uses collected criteria and does not promote incomplete leads', () => {
  const incomplete = evaluateLead({ phone: '+919876543210', preferredLocation: 'Jaipur' })
  assert.equal(incomplete.leadStatus, 'New')
  assert.ok(incomplete.missingFields.includes('budget'))
  const complete = evaluateLead({
    phone: '+919876543210',
    budget: { max: 4000000 },
    preferredLocation: 'Jaipur',
    city: 'Jaipur',
    bhk: 2,
    purpose: 'Buy',
  })
  assert.equal(complete.leadStatus, 'Qualified')
  assert.equal(complete.qualificationStatus, 'Qualified')
})

test.before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri(), { dbName: 'zameenai_ai_test' })
  await Promise.all(models.map((model) => model.createIndexes()))
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve) })
  baseUrl = 'http://127.0.0.1:' + server.address().port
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

test('chat persists context and history, recommends actual available records, qualifies a lead, and only books after creation', async () => {
  await models[1].create(home())
  const first = await request('/api/ai/chat', {
    message: 'My name is Asha. I need a 2 BHK apartment in Jaipur under 45 lakh to buy. My phone number is +91 98765 43210.',
  })
  assert.equal(first.status, 200, JSON.stringify(first.payload))
  assert.equal(first.payload.success, true)
  assert.equal(first.payload.data.recommendations.length, 1)
  assert.equal(first.payload.data.recommendations[0].referenceCode, 'ZAI-101')
  assert.equal(first.payload.data.recommendations[0].price, 4000000)
  assert.equal(first.payload.data.qualification.leadStatus, 'Qualified')

  const followup = await request('/api/ai/chat', {
    conversationId: first.payload.data.conversationId,
    sessionToken: first.payload.data.sessionToken,
    message: 'I would like a site visit for ZAI-101 on 2030-06-10 at 2:30 pm.',
  })
  assert.equal(followup.status, 200)
  assert.equal(followup.payload.data.siteVisit.bookingStatus, 'Requested')
  assert.match(followup.payload.data.message, /broker confirmation is still pending/)
  assert.equal(await SiteVisit.countDocuments(), 1)

  const saved = await Conversation.findById(first.payload.data.conversationId)
  assert.equal(saved.messages.length, 4)
  assert.equal(saved.aiRequirements.budget.max, 4500000)
  assert.equal(saved.aiRequirements.selectedPropertyRef, 'ZAI-101')

  const qualify = await request('/api/ai/qualify-lead', {
    conversationId: first.payload.data.conversationId,
    sessionToken: first.payload.data.sessionToken,
  })
  assert.equal(qualify.status, 200)
  assert.equal(qualify.payload.data.persisted, true)
  assert.equal(qualify.payload.data.leadStatus, 'Qualified')
})

test('recommendations never fabricate and exclude unpublished or unavailable properties', async () => {
  await models[1].create([
    home(),
    home({ referenceCode: 'ZAI-102', title: 'Private listing', isPublished: false }),
    home({ referenceCode: 'ZAI-103', title: 'Sold listing', availability: 'Sold' }),
  ])
  const result = await request('/api/ai/recommend-properties', {
    requirements: { preferredLocation: 'Jaipur', budget: { max: 5000000 }, bhk: 2 },
  })
  assert.equal(result.status, 200, JSON.stringify(result.payload))
  assert.deepEqual(result.payload.data.recommendations.map((property) => property.referenceCode), ['ZAI-101'])

  await models[1].deleteMany({})
  const empty = await request('/api/ai/recommend-properties', {
    requirements: { preferredLocation: 'Jaipur', budget: { max: 5000000 } },
  })
  assert.deepEqual(empty.payload.data.recommendations, [])
  assert.match(empty.payload.data.message, /No published available properties/)

  const chatNoMatch = await request('/api/ai/chat', {
    message: 'I want a 3 BHK villa in Jaipur under 20 lakh to buy.',
  })
  assert.deepEqual(chatNoMatch.payload.data.recommendations, [])
  assert.match(chatNoMatch.payload.data.message, /could not find a published, available property/)
  assert.equal(chatNoMatch.payload.data.handoff.brokerNotified, false)
})

test('missing visit fields and invalid session tokens do not create appointments', async () => {
  await models[1].create(home())
  const start = await request('/api/ai/chat', { message: 'I would like to arrange a site visit.' })
  assert.equal(start.status, 200)
  assert.ok(start.payload.data.missingFields.includes('property'))
  const booking = await request('/api/ai/book-site-visit', {
    conversationId: start.payload.data.conversationId,
    sessionToken: start.payload.data.sessionToken,
    propertyRef: 'ZAI-101',
    visitDate: '2030-06-10',
    visitTime: '14:30',
  })
  assert.equal(booking.status, 200)
  assert.equal(booking.payload.data.created, false)
  assert.ok(booking.payload.data.missingFields.includes('phone'))
  assert.equal(await SiteVisit.countDocuments(), 0)

  const invalidSession = await request('/api/ai/chat', {
    conversationId: start.payload.data.conversationId,
    sessionToken: 'invalid-session-token-which-is-long-enough',
    message: 'More details',
  })
  assert.equal(invalidSession.status, 401)
})

test('human handoff records reason and pending notification truthfully', async () => {
  const result = await request('/api/ai/chat', { message: 'Please connect me to a human broker.' })
  assert.equal(result.status, 200)
  assert.equal(result.payload.data.handoff.status, 'Pending')
  assert.equal(result.payload.data.handoff.brokerNotified, false)
  const record = await Conversation.findById(result.payload.data.conversationId)
  assert.equal(record.handoff.reason, 'Customer requested a human broker')
})

test('provider errors fall back safely and create a pending human handoff', async () => {
  const broken = createAiOrchestrator({
    llm: createLlmService({ provider: { generateText: async () => { throw new Error('provider offline') } } }),
  })
  const result = await broken.chat({ message: 'Hello there.' })
  assert.match(result.message, /request for broker assistance/)
  assert.equal(result.handoff.brokerNotified, false)
})

test('provider timeout aborts the configured adapter request', async () => {
  let aborted = false
  const llm = createLlmService({
    timeoutMs: 10,
    provider: {
      generateText: ({ signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')) }, { once: true })
      }),
    },
  })
  await assert.rejects(llm.generateText({ systemPrompt: 'test', messages: [] }), (error) => error.code === 'AI_TIMEOUT')
  assert.equal(aborted, true)
})
