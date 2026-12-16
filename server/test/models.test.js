const test = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const Lead = require('../src/models/Lead')
const Property = require('../src/models/Property')
const SiteVisit = require('../src/models/SiteVisit')
const Conversation = require('../src/models/Conversation')
const FollowUp = require('../src/models/FollowUp')
const KippsLeadDeduplication = require('../src/models/KippsLeadDeduplication')

const objectId = () => new mongoose.Types.ObjectId()
async function validationErrors(document) {
  try {
    await document.validate()
    return {}
  } catch (error) {
    return error.errors ?? {}
  }
}
const hasIndex = (model, fields, predicate = () => true) => model.schema.indexes().some(
  ([indexFields, options]) => JSON.stringify(indexFields) === JSON.stringify(fields) && predicate(options),
)

test('Lead preserves its existing shape and validates a qualified enquiry', async () => {
  const lead = new Lead({
    name: 'Asha Sharma',
    phone: '+91 (98765) 43210',
    email: 'ASHA@example.com',
    budget: { min: 3000000, max: 4000000 },
    preferredLocation: 'Vaishali Nagar, Jaipur',
    propertyType: 'Apartment',
    bhk: 2,
    purpose: 'Buy',
    source: 'Website',
    status: 'New',
    qualification: { status: 'Qualified', score: 85, budgetConfirmed: true },
  })

  assert.deepEqual(await validationErrors(lead), {})
  assert.equal(lead.email, 'asha@example.com')
  assert.equal(lead.propertyType, 'Apartment')
  assert.equal(lead.status, 'New')
  assert.equal(lead.qualification.status, 'Qualified')
})

test('Lead rejects invalid contact, budget, and qualification values', async () => {
  const lead = new Lead({
    phone: 'call-me',
    email: 'not-an-email',
    budget: { min: 4000000, max: 3000000 },
    qualification: { score: 101 },
  })
  const errors = await validationErrors(lead)

  assert.ok(errors.phone)
  assert.ok(errors.email)
  assert.ok(errors['budget.max'])
  assert.ok(errors['qualification.score'])
})

test('Property validates price, location, BHK, type, and availability', async () => {
  const property = new Property({
    referenceCode: 'jaipur-001',
    title: 'Two bedroom apartment',
    price: 3900000,
    location: { locality: 'Vaishali Nagar', city: 'Jaipur', state: 'Rajasthan' },
    bhk: 2,
    propertyType: 'Apartment',
    availability: 'Available',
  })

  assert.deepEqual(await validationErrors(property), {})
  assert.equal(property.referenceCode, 'JAIPUR-001')
  assert.equal(property.currency, 'INR')
})

test('Property rejects incomplete residential listings and invalid status values', async () => {
  const property = new Property({
    title: 'Incomplete listing',
    price: -1,
    location: { city: 'Jaipur' },
    propertyType: 'Apartment',
    availability: 'Maybe',
  })
  const errors = await validationErrors(property)

  assert.ok(errors.referenceCode)
  assert.ok(errors.price)
  assert.ok(errors['location.locality'])
  assert.ok(errors['location.state'])
  assert.ok(errors.bhk)
  assert.ok(errors.availability)
})

test('SiteVisit validates its lead/property references, local date/time, and booking state', async () => {
  const visit = new SiteVisit({
    lead: objectId(),
    property: objectId(),
    visitDate: new Date('2030-06-10T00:00:00.000Z'),
    visitTime: '14:30',
    timeZone: 'Asia/Kolkata',
    bookingStatus: 'Requested',
  })

  assert.deepEqual(await validationErrors(visit), {})
})

test('SiteVisit rejects malformed time and missing references', async () => {
  const visit = new SiteVisit({ visitDate: new Date(), visitTime: '2:75', timeZone: 'Not/AZone' })
  const errors = await validationErrors(visit)

  assert.ok(errors.lead)
  assert.ok(errors.property)
  assert.ok(errors.visitTime)
  assert.ok(errors.timeZone)
})

test('Conversation validates channel information and message records', async () => {
  const conversation = new Conversation({
    lead: objectId(),
    property: objectId(),
    channel: 'Website',
    externalConversationId: 'web-thread-123',
    messages: [{ direction: 'Inbound', sender: 'Customer', content: 'I need a two bedroom home.', externalMessageId: 'provider-message-1' }],
  })

  assert.deepEqual(await validationErrors(conversation), {})
  assert.ok(conversation.messages[0].sentAt instanceof Date)
  assert.equal(conversation.messages[0].deliveryStatus, 'Pending')
})

test('Conversation rejects unsupported channels and invalid messages', async () => {
  const conversation = new Conversation({
    lead: objectId(),
    channel: 'SMS',
    messages: [{ direction: 'Sideways', sender: 'Robot', content: '' }],
  })
  const errors = await validationErrors(conversation)

  assert.ok(errors.channel)
  assert.ok(errors['messages.0.direction'])
  assert.ok(errors['messages.0.sender'])
  assert.ok(errors['messages.0.content'])
})

test('FollowUp validates schedule, completion, priority, and related references', async () => {
  const followUp = new FollowUp({
    lead: objectId(),
    conversation: objectId(),
    property: objectId(),
    siteVisit: objectId(),
    type: 'Call',
    scheduledAt: new Date('2030-06-11T10:00:00.000Z'),
    status: 'Completed',
    completedAt: new Date('2030-06-11T10:05:00.000Z'),
    priority: 'High',
  })

  assert.deepEqual(await validationErrors(followUp), {})
})

test('FollowUp rejects missing schedule, references, and incomplete completion state', async () => {
  const followUp = new FollowUp({ type: 'Unknown', status: 'Completed' })
  const errors = await validationErrors(followUp)

  assert.ok(errors.lead)
  assert.ok(errors.type)
  assert.ok(errors.scheduledAt)
  assert.ok(errors.status)
})

test('Every model enables createdAt/updatedAt timestamps and has query indexes', () => {
  const models = [Lead, Property, SiteVisit, Conversation, FollowUp]
  for (const model of models) {
    assert.equal(model.schema.options.timestamps, true, `${model.modelName} timestamps`)
    assert.ok(model.schema.path('createdAt'), `${model.modelName}.createdAt`)
    assert.ok(model.schema.path('updatedAt'), `${model.modelName}.updatedAt`)
  }

  assert.ok(hasIndex(Lead, { phone: 1, createdAt: -1 }))
  assert.ok(hasIndex(Property, { referenceCode: 1 }, (options) => options.unique === true))
  assert.ok(hasIndex(SiteVisit, { lead: 1, visitDate: 1 }))
  assert.ok(hasIndex(SiteVisit, { activeBookingKey: 1 }, (options) => options.unique === true && options.sparse === true))
  assert.ok(hasIndex(Conversation, { channel: 1, externalConversationId: 1 }, (options) => options.unique === true))
  assert.ok(hasIndex(Conversation, { channel: 1, 'messages.externalMessageId': 1 }, (options) => options.unique === true))
  assert.ok(hasIndex(FollowUp, { lead: 1, scheduledAt: 1, status: 1 }))
  assert.ok(hasIndex(FollowUp, { conversation: 1, scheduledAt: 1 }))
})

test('Kipps lead deduplication declares its unique fingerprint and zero-second TTL indexes', () => {
  assert.ok(hasIndex(
    KippsLeadDeduplication,
    { fingerprintHash: 1 },
    (options) => options.unique === true,
  ))
  assert.ok(hasIndex(
    KippsLeadDeduplication,
    { expiresAt: 1 },
    (options) => options.expireAfterSeconds === 0,
  ))
})

test('Related records use separate ObjectId references', () => {
  assert.equal(SiteVisit.schema.path('lead').options.ref, 'Lead')
  assert.equal(SiteVisit.schema.path('property').options.ref, 'Property')
  assert.equal(Conversation.schema.path('lead').options.ref, 'Lead')
  assert.equal(Conversation.schema.path('property').options.ref, 'Property')
  assert.equal(FollowUp.schema.path('lead').options.ref, 'Lead')
  assert.equal(FollowUp.schema.path('conversation').options.ref, 'Conversation')
  assert.equal(FollowUp.schema.path('property').options.ref, 'Property')
  assert.equal(FollowUp.schema.path('siteVisit').options.ref, 'SiteVisit')
  assert.equal(require('../models/Lead'), Lead)
})

test('Conversation supports anonymous AI sessions while keeping session secrets excluded', () => {
  assert.equal(Conversation.schema.path('lead').options.required, undefined)
  assert.equal(Conversation.schema.path('sessionTokenHash').options.select, false)
  assert.equal(Conversation.schema.path('aiRequirements').schema.path('selectedProperty').options.ref, 'Property')
  assert.deepEqual(Conversation.schema.path('handoff').schema.path('status').enumValues, ['Pending', 'Resolved'])
  assert.ok(hasIndex(Conversation, { sessionTokenHash: 1 }, (options) => options.unique === true && options.sparse === true))
})
