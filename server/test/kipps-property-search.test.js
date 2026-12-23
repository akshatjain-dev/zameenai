process.env.NODE_ENV = 'test'
process.env.LEAD_INTEGRATION_API_KEY = 'kipps-property-search-test-key-not-for-production'

const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const app = require('../src/app')
const Property = require('../src/models/Property')

const token = process.env.LEAD_INTEGRATION_API_KEY
let mongo
let server
let baseUrl

async function search(query = '', options = {}) {
  const headers = {
    ...(options.body !== undefined || options.rawBody !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.authorization !== null ? { Authorization: options.authorization || `Bearer ${token}` } : {}),
  }
  if (options.body !== undefined || options.rawBody !== undefined) {
    const body = options.rawBody ?? JSON.stringify(options.body)
    const response = await new Promise((resolve, reject) => {
      const request = http.request(`${baseUrl}/api/integrations/kipps/properties/search${query}`, {
        method: 'GET',
        headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
      }, (incoming) => {
        const chunks = []
        incoming.on('data', (chunk) => chunks.push(chunk))
        incoming.on('end', () => resolve({ status: incoming.statusCode, payload: JSON.parse(Buffer.concat(chunks).toString()) }))
      })
      request.on('error', reject)
      request.end(body)
    })
    return response
  }

  const response = await fetch(`${baseUrl}/api/integrations/kipps/properties/search${query}`, { method: 'GET', headers })
  return { status: response.status, payload: await response.json() }
}

async function property(overrides = {}) {
  return Property.create({
    referenceCode: `TEST-${Math.random().toString(36).slice(2, 9)}`,
    title: 'Test listing',
    description: 'A normal test listing.',
    price: 4500000,
    currency: 'INR',
    location: { locality: 'Vaishali Nagar', city: 'Jaipur', state: 'Rajasthan' },
    bhk: 2,
    propertyType: 'Apartment',
    availability: 'Available',
    isPublished: true,
    ...overrides,
  })
}

test.before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri(), { dbName: 'zameenai_kipps_search_test' })
  await Property.createIndexes()
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

test.beforeEach(async () => {
  await Property.deleteMany({})
})

test.after(async () => {
  if (server) {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
  await mongoose.disconnect()
  if (mongo) await mongo.stop()
})

test('empty strings and sentinel numeric values return HTTP 200 without inventing filters', async () => {
  const empty = await search('?preferredLocation=&budgetMin=&budgetMax=&bhk=&propertyType=')
  assert.equal(empty.status, 200)
  assert.equal(empty.payload.status, 'invalid_input')
  assert.deepEqual(empty.payload.filters_used, {})

  const sentinels = await search('?budgetMin=null&budgetMax=undefined&bhk=none')
  assert.equal(sentinels.status, 200)
  assert.equal(sentinels.payload.status, 'invalid_input')
  assert.deepEqual(sentinels.payload.filters_used, {})
})

test('numeric strings and lowercase property types are normalized', async () => {
  const listing = await property({ referenceCode: 'SEARCH-REF-1' })
  const response = await search('?budgetMin=4000000&budgetMax=5000000&bhk=2&propertyType=apartment')
  assert.equal(response.status, 200)
  assert.equal(response.payload.status, 'ok')
  assert.deepEqual(response.payload.filters_used, {
    budgetMin: 4000000,
    budgetMax: 5000000,
    bhk: 2,
    propertyType: 'Apartment',
  })
  assert.equal(response.payload.properties[0].price_text, '₹45 lakh')
  assert.equal(response.payload.properties[0].propertyId, listing._id.toString())
  assert.equal(mongoose.isValidObjectId(response.payload.properties[0].propertyId), true)
  assert.equal(response.payload.properties[0].ref, 'SEARCH-REF-1')
})

test('flat and land aliases map to Apartment and Plot, and plots need no BHK', async () => {
  await property({ referenceCode: 'FLAT-1' })
  const flat = await search('?propertyType=flat')
  assert.equal(flat.payload.filters_used.propertyType, 'Apartment')
  assert.equal(flat.payload.count, 1)

  await property({ referenceCode: 'LAND-1', propertyType: 'Plot', bhk: undefined })
  const land = await search('?propertyType=land')
  assert.equal(land.payload.status, 'ok')
  assert.equal(land.payload.filters_used.propertyType, 'Plot')
  assert.equal(land.payload.properties[0].type, 'Plot')
  assert.equal(land.payload.properties[0].bhk, undefined)
})

test('city only, locality only, and locality plus city searches are supported', async () => {
  await property({ referenceCode: 'CITY-1' })
  await property({ referenceCode: 'LOCAL-1', location: { locality: 'Mansarovar', city: 'Jaipur', state: 'Rajasthan' } })

  const city = await search('?preferredLocation=Jaipur')
  assert.equal(city.payload.count, 2)
  const locality = await search('?preferredLocation=Vaishali%20Nagar')
  assert.deepEqual(locality.payload.properties.map((item) => item.ref), ['CITY-1'])
  const pair = await search('?preferredLocation=Vaishali%20Nagar%2C%20Jaipur')
  assert.deepEqual(pair.payload.properties.map((item) => item.ref), ['CITY-1'])

  const extraParts = await search('?preferredLocation=Vaishali%20Nagar%2C%20Jaipur%2C%20Rajasthan')
  assert.deepEqual(extraParts.payload.properties.map((item) => item.ref), ['CITY-1'])
  assert.ok(extraParts.payload.notes.some((note) => note.includes('only the locality and city were used')))
})

test('the adapter caps returned matches at five', async () => {
  await Promise.all(Array.from({ length: 6 }, (_, index) => property({ referenceCode: `LIMIT-${index}` })))
  const response = await search('?preferredLocation=Jaipur')
  assert.equal(response.payload.count, 5)
  assert.equal(response.payload.properties.length, 5)
})

test('valid searches with no matches return no_results, and invalid numeric input is noted and ignored', async () => {
  const noResults = await search('?preferredLocation=Jodhpur')
  assert.equal(noResults.status, 200)
  assert.equal(noResults.payload.status, 'no_results')
  assert.deepEqual(noResults.payload.properties, [])

  await property()
  const invalidBudget = await search('?budgetMin=not-a-number&preferredLocation=Jaipur')
  assert.equal(invalidBudget.status, 200)
  assert.equal(invalidBudget.payload.status, 'ok')
  assert.ok(invalidBudget.payload.notes.some((note) => note.includes('budgetMin was ignored')))
  assert.equal(Object.hasOwn(invalidBudget.payload.filters_used, 'budgetMin'), false)

  const unknownType = await search('?propertyType=Castle&preferredLocation=Jaipur')
  assert.equal(unknownType.payload.status, 'ok')
  assert.ok(unknownType.payload.notes.some((note) => note.includes('propertyType was ignored')))
  assert.equal(Object.hasOwn(unknownType.payload.filters_used, 'propertyType'), false)
})

test('unknown and repeated parameters and a valid JSON GET body are ignored', async () => {
  await property()
  const response = await search('?preferredLocation=Jaipur&preferredLocation=Jodhpur&unknown=value', {
    body: { propertyType: 'Plot' },
  })
  assert.equal(response.status, 200)
  assert.equal(response.payload.status, 'invalid_input')
  assert.deepEqual(response.payload.filters_used, {})
  assert.ok(response.payload.notes.some((note) => note.includes('preferredLocation was ignored')))

  const malformedBody = await search('?preferredLocation=Jaipur', { rawBody: '{not valid json' })
  assert.equal(malformedBody.status, 200)
  assert.equal(malformedBody.payload.status, 'ok')
})

test('missing and invalid bearer tokens are rejected', async () => {
  assert.equal((await search('', { authorization: null })).status, 401)
  assert.equal((await search('', { authorization: 'Bearer invalid-token' })).status, 401)
})

test('unexpected search failures return 503 with the stable error response', async () => {
  const originalAggregate = Property.aggregate
  Property.aggregate = () => { throw new Error('private database failure detail') }
  try {
    const response = await search('?preferredLocation=Jaipur')
    assert.equal(response.status, 503)
    assert.deepEqual(response.payload, { status: 'error', message: 'search temporarily unavailable' })
  } finally {
    Property.aggregate = originalAggregate
  }
})

test('demo disclaimer appears only when a returned property is marked demo', async () => {
  await property({ referenceCode: 'DEMO-JP-1', description: 'Testing listing.' })
  await property({ referenceCode: 'SYNTHETIC-1', description: 'Synthetic testing listing.' })
  const demo = await search('?preferredLocation=Jaipur')
  assert.equal(demo.payload.properties.every((item) => item.is_demo), true)
  assert.match(demo.payload.demo_disclaimer, /synthetic DEMO listing/)
  assert.equal(demo.payload.properties[0].price_text, '₹45 lakh')

  await Property.deleteMany({})
  await property({ referenceCode: 'REAL-TEST-1', price: 12000000 })
  const ordinary = await search('?preferredLocation=Jaipur')
  assert.equal(ordinary.payload.properties[0].is_demo, false)
  assert.equal(ordinary.payload.properties[0].price_text, '₹1.2 crore')
  assert.equal(Object.hasOwn(ordinary.payload, 'demo_disclaimer'), false)
})
