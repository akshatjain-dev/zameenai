import api, { inquiryApi } from '../lib/api.js'

export const createLead = (
  lead,
  client = inquiryApi,
  { captchaToken, idempotencyKey } = {},
) => client.post('/api/leads', lead, {
  headers: {
    'Idempotency-Key': idempotencyKey,
    'X-Turnstile-Token': captchaToken,
  },
})
export const getLead = (id, client = api) => client.get(`/leads/${id}`)
export const updateLead = (id, changes, client = api) => client.patch(`/leads/${id}`, changes)
export const deleteLead = (id, client = api) => client.delete(`/leads/${id}`)

export const searchProperties = (filters, client = api) =>
  client.get('/properties', { params: filters })

export const getDashboardStats = (client = api) => client.get('/dashboard/stats')
export const listLeads = (filters, client = api) => client.get('/leads', { params: filters })
export const createProperty = (property, client = api) => client.post('/properties', property)
export const getProperty = (id, client = api) => client.get(`/properties/${id}`)
export const updateProperty = (id, changes, client = api) => client.patch(`/properties/${id}`, changes)
export const deleteProperty = (id, client = api) => client.delete(`/properties/${id}`)
export const listSiteVisits = (filters, client = api) => client.get('/site-visits', { params: filters })
export const createSiteVisit = (visit, client = api) => client.post('/site-visits', visit)
export const getSiteVisit = (id, client = api) => client.get(`/site-visits/${id}`)
export const updateSiteVisit = (id, changes, client = api) => client.patch(`/site-visits/${id}`, changes)
export const deleteSiteVisit = (id, client = api) => client.delete(`/site-visits/${id}`)
export const listFollowUps = (filters, client = api) => client.get('/follow-ups', { params: filters })
export const createFollowUp = (followUp, client = api) => client.post('/follow-ups', followUp)
export const getFollowUp = (id, client = api) => client.get(`/follow-ups/${id}`)
export const updateFollowUp = (id, changes, client = api) => client.patch(`/follow-ups/${id}`, changes)
export const deleteFollowUp = (id, client = api) => client.delete(`/follow-ups/${id}`)
export const listConversations = (filters, client = api) => client.get('/conversations', { params: filters })
export const createConversation = (conversation, client = api) => client.post('/conversations', conversation)
export const getConversation = (id, client = api) => client.get(`/conversations/${id}`)
export const addConversationMessage = (id, message, client = api) => client.post(`/conversations/${id}/messages`, message)

export function getApiErrorMessage(error) {
  return error?.message || 'Something went wrong. Please try again.'
}
