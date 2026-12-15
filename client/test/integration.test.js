import test from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'
import {
  createLead, searchProperties, getDashboardStats, listLeads, getLead, updateLead, deleteLead,
  createProperty, getProperty, updateProperty, deleteProperty, listSiteVisits, createSiteVisit,
  getSiteVisit, updateSiteVisit, deleteSiteVisit, listFollowUps, createFollowUp, getFollowUp,
  updateFollowUp, deleteFollowUp, listConversations, createConversation, getConversation, addConversationMessage,
} from '../src/services/api.js'
import { toLeadPayload, validateInquiry } from '../src/lib/inquiry.js'
import { buildPropertySearchParams } from '../src/lib/property-search.js'

function makeClient() {
  const calls = []
  const client = axios.create({
    adapter: async (config) => {
      calls.push(config)
      return { data: { success: true, data: [] }, status: 200, statusText: 'OK', headers: {}, config }
    },
  })
  return { client, calls }
}

test('inquiry validation reports missing/invalid fields and accepts valid preferences', () => {
  assert.deepEqual(Object.keys(validateInquiry({ name: '', phone: 'bad', email: 'bad', budget: '', preferredLocation: '', propertyType: '', bhk: '', purpose: '' })).sort(),
    ['budget', 'email', 'name', 'phone', 'preferredLocation', 'propertyType', 'purpose'])
  const values = { name: ' Asha ', phone: '+91 98765 43210', email: 'ASHA@example.com', budget: '4500000', preferredLocation: ' Jaipur ', propertyType: 'Apartment', bhk: '2', purpose: 'Buy' }
  assert.deepEqual(validateInquiry(values), {})
  assert.deepEqual(toLeadPayload(values), {
    name: 'Asha', phone: '+91 98765 43210', email: 'ASHA@example.com', budget: { max: 4500000 },
    preferredLocation: 'Jaipur', propertyType: 'Apartment', bhk: 2, purpose: 'Buy', source: 'Website',
  })
})

test('lead and property API services call the configured routes with payload and filters', async () => {
  const { client, calls } = makeClient()
  await createLead(
    { name: 'Asha', phone: '+91 98765 43210' },
    client,
    { captchaToken: 'captcha-token', idempotencyKey: 'frontend-request-0001' },
  )
  await searchProperties({ city: 'Jaipur', minPrice: 1000000, page: 2, limit: 9 }, client)
  assert.equal(calls[0].url, '/api/leads')
  assert.deepEqual(JSON.parse(calls[0].data), { name: 'Asha', phone: '+91 98765 43210' })
  assert.equal(calls[0].headers.get('X-Turnstile-Token'), 'captcha-token')
  assert.equal(calls[0].headers.get('Idempotency-Key'), 'frontend-request-0001')
  assert.equal(calls[1].url, '/properties')
  assert.deepEqual(calls[1].params, { city: 'Jaipur', minPrice: 1000000, page: 2, limit: 9 })
})

test('property search params omit empty filters and preserve pagination', () => {
  assert.deepEqual(buildPropertySearchParams({ city: 'Jaipur', locality: '', bhk: '2', availability: 'Available' }, 3, 9), {
    page: 3, limit: 9, city: 'Jaipur', bhk: '2', availability: 'Available',
  })
})

test('reusable broker service methods target the Phase 3 API contracts', async () => {
  const { client, calls } = makeClient()
  await listLeads({ status: 'New' }, client)
  await getLead('lead-id', client)
  await updateLead('lead-id', { status: 'Qualified' }, client)
  await deleteLead('lead-id', client)
  await createProperty({ referenceCode: 'ZAI-1' }, client)
  await getProperty('property-id', client)
  await updateProperty('property-id', { price: 1 }, client)
  await deleteProperty('property-id', client)
  await listSiteVisits({ status: 'Requested' }, client)
  await createSiteVisit({ lead: 'lead-id' }, client)
  await getSiteVisit('visit-id', client)
  await updateSiteVisit('visit-id', { bookingStatus: 'Confirmed' }, client)
  await deleteSiteVisit('visit-id', client)
  await listFollowUps({ status: 'Pending' }, client)
  await createFollowUp({ lead: 'lead-id' }, client)
  await getFollowUp('followup-id', client)
  await updateFollowUp('followup-id', { status: 'Completed' }, client)
  await deleteFollowUp('followup-id', client)
  await listConversations({ channel: 'Website' }, client)
  await createConversation({ lead: 'lead-id', channel: 'Website' }, client)
  await getConversation('conversation-id', client)
  await addConversationMessage('conversation-id', { content: 'Hello' }, client)
  await getDashboardStats(client)
  assert.deepEqual(calls.map(({ url, method }) => [method, url]), [
    ['get', '/leads'], ['get', '/leads/lead-id'], ['patch', '/leads/lead-id'], ['delete', '/leads/lead-id'],
    ['post', '/properties'], ['get', '/properties/property-id'], ['patch', '/properties/property-id'], ['delete', '/properties/property-id'],
    ['get', '/site-visits'], ['post', '/site-visits'], ['get', '/site-visits/visit-id'], ['patch', '/site-visits/visit-id'], ['delete', '/site-visits/visit-id'],
    ['get', '/follow-ups'], ['post', '/follow-ups'], ['get', '/follow-ups/followup-id'], ['patch', '/follow-ups/followup-id'], ['delete', '/follow-ups/followup-id'],
    ['get', '/conversations'], ['post', '/conversations'], ['get', '/conversations/conversation-id'], ['post', '/conversations/conversation-id/messages'],
    ['get', '/dashboard/stats'],
  ])
})
