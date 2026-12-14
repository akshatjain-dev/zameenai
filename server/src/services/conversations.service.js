const Lead = require('../models/Lead')
const Property = require('../models/Property')
const Conversation = require('../models/Conversation')
const ApiError = require('../utils/api-error')
const { findPage } = require('../utils/pagination')
const {
  assertAllowedFields,
  assertAllowedQuery,
  parseEnumParam,
  parseObjectId,
  parsePagination,
  parseSort,
} = require('../utils/request')

const conversationFields = ['lead', 'property', 'channel', 'externalConversationId', 'messages']
const messageFields = ['direction', 'sender', 'content', 'sentAt', 'deliveryStatus', 'externalMessageId']

function sanitizeMessage(message) {
  assertAllowedFields(message, messageFields)
  return { ...message }
}

function sanitizeConversationBody(body) {
  assertAllowedFields(body, conversationFields)
  const payload = { ...body }
  if (Object.hasOwn(payload, 'lead')) payload.lead = parseObjectId(payload.lead, 'lead')
  if (Object.hasOwn(payload, 'property') && payload.property != null) {
    payload.property = parseObjectId(payload.property, 'property')
  }
  if (Object.hasOwn(payload, 'messages')) {
    if (!Array.isArray(payload.messages)) throw new ApiError(400, 'INVALID_BODY', 'messages must be an array.')
    if (payload.messages.length > 1000) throw new ApiError(400, 'INVALID_BODY', 'messages cannot contain more than 1000 items.')
    payload.messages = payload.messages.map(sanitizeMessage)
  }
  return payload
}

function ensureUniqueMessageIds(messages) {
  const ids = messages.map((message) => message.externalMessageId).filter(Boolean)
  if (new Set(ids).size !== ids.length) {
    throw new ApiError(409, 'DUPLICATE_MESSAGE_ID', 'The request contains duplicate external message IDs.')
  }
  return ids
}

async function ensureReferences(leadId, propertyId) {
  const [lead, property] = await Promise.all([
    Lead.exists({ _id: leadId }),
    propertyId ? Property.exists({ _id: propertyId }) : Promise.resolve(true),
  ])
  if (!lead) throw new ApiError(404, 'LEAD_NOT_FOUND', 'Lead was not found.')
  if (!property) throw new ApiError(404, 'PROPERTY_NOT_FOUND', 'Property was not found.')
}

async function ensureMessageIdsAvailable(channel, ids) {
  if (!ids.length) return
  const existing = await Conversation.find({
    channel,
    'messages.externalMessageId': { $in: ids },
  }).select('messages.externalMessageId').lean()
  const existingIds = new Set(existing.flatMap((conversation) =>
    conversation.messages.map((message) => message.externalMessageId).filter(Boolean),
  ))
  if (ids.some((id) => existingIds.has(id))) {
    throw new ApiError(409, 'DUPLICATE_MESSAGE_ID', 'An external message ID is already stored for this channel.')
  }
}

function buildFilter(query) {
  const filter = {}
  if (query.leadId) filter.lead = parseObjectId(String(query.leadId), 'leadId')
  if (query.propertyId) filter.property = parseObjectId(String(query.propertyId), 'propertyId')
  const channel = parseEnumParam(query, 'channel', Conversation.schema.path('channel').enumValues)
  if (channel) filter.channel = channel
  if (query.externalConversationId) {
    const externalConversationId = String(query.externalConversationId).trim()
    if (externalConversationId.length > 200) {
      throw new ApiError(400, 'INVALID_QUERY', 'externalConversationId cannot exceed 200 characters.')
    }
    filter.externalConversationId = externalConversationId
  }
  return filter
}

async function list(query) {
  assertAllowedQuery(query, ['leadId', 'propertyId', 'channel', 'externalConversationId', 'sortBy', 'sortOrder', 'page', 'limit'])
  const pagination = parsePagination(query)
  const sort = parseSort(query, ['createdAt', 'updatedAt', 'channel'], 'updatedAt')
  const filter = buildFilter(query)
  const [data, total] = await Promise.all([
    Conversation.find(filter).select('-messages').sort(sort).skip(pagination.skip).limit(pagination.limit).lean(),
    Conversation.countDocuments(filter),
  ])
  return { data, pagination: { page: pagination.page, limit: pagination.limit, total, pages: Math.ceil(total / pagination.limit) } }
}

async function getById(id) {
  const conversationId = parseObjectId(id)
  const conversation = await Conversation.findById(conversationId).lean()
  if (!conversation) throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation was not found.')
  return conversation
}

async function create(body) {
  const payload = sanitizeConversationBody(body)
  if (!payload.lead || !payload.channel) {
    throw new ApiError(400, 'INVALID_BODY', 'lead and channel are required.')
  }
  await ensureReferences(payload.lead, payload.property)
  const ids = ensureUniqueMessageIds(payload.messages || [])
  await ensureMessageIdsAvailable(payload.channel, ids)
  const conversation = await Conversation.create(payload)
  return conversation.toObject()
}

async function addMessage(id, body) {
  const conversationId = parseObjectId(id)
  const message = sanitizeMessage(body)
  const conversation = await Conversation.findById(conversationId)
  if (!conversation) throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation was not found.')
  const ids = ensureUniqueMessageIds([message])
  await ensureMessageIdsAvailable(conversation.channel, ids)
  conversation.messages.push(message)
  await conversation.save()
  return conversation.toObject()
}

module.exports = { list, getById, create, addMessage }
