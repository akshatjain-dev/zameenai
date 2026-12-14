const ApiError = require('../utils/api-error')
const { assertAllowedFields, parseEnumParam, parseObjectId } = require('../utils/request')
const { extractMessageIntent, mergeRequirements } = require('./services/intent-extractor')
const { syncLead } = require('./services/lead-manager')
const { findRecommendations } = require('./services/property-matcher')
const { recordHandoff, publicHandoff } = require('./services/human-handoff')
const { createSession, getSession, appendMessage } = require('./services/conversation-manager')
const { createVisit, findPublishedProperty, validateVisitDate, validateVisitTime } = require('./services/site-visit-workflow')
const { createLlmService } = require('./services/llm.service')
const responses = require('./services/response-builder')
const prompts = require('./prompts/system-prompts')

const chatChannels = ['WhatsApp', 'Website', 'Phone', 'Email', 'Other']
const propertyTypes = ['Apartment', 'Villa', 'Plot', 'Independent House', 'Other']
const purposes = ['Buy', 'Rent', 'Other']

function validateChatBody(body) {
  assertAllowedFields(body, ['message', 'conversationId', 'sessionToken', 'channel'])
  if (typeof body.message !== 'string' || !body.message.trim() || body.message.trim().length > 4000) {
    throw new ApiError(400, 'INVALID_MESSAGE', 'message must contain 1 to 4000 characters.')
  }
  if (body.channel != null && !chatChannels.includes(body.channel)) {
    throw new ApiError(400, 'INVALID_CHANNEL', 'channel is not supported.')
  }
  if (Boolean(body.conversationId) !== Boolean(body.sessionToken)) {
    throw new ApiError(400, 'INVALID_AI_SESSION', 'conversationId and sessionToken must be supplied together.')
  }
}

function sanitizeRequirements(input) {
  assertAllowedFields(input, ['name', 'phone', 'email', 'budget', 'preferredLocation', 'city', 'locality', 'bhk', 'propertyType', 'purpose', 'timeline', 'preferences'])
  const result = {}
  for (const field of ['name', 'phone', 'email', 'preferredLocation', 'city', 'locality']) {
    if (input[field] == null) continue
    if (typeof input[field] !== 'string' || !input[field].trim() || input[field].length > 254) {
      throw new ApiError(400, 'INVALID_REQUIREMENT', field + ' must be a non-empty string.')
    }
    result[field] = input[field].trim()
  }
  if (input.budget != null) {
    assertAllowedFields(input.budget, ['min', 'max'])
    result.budget = {}
    for (const field of ['min', 'max']) {
      if (input.budget[field] == null) continue
      const amount = Number(input.budget[field])
      if (!Number.isSafeInteger(amount) || amount < 0) throw new ApiError(400, 'INVALID_BUDGET', 'budget.' + field + ' must be a non-negative whole rupee amount.')
      result.budget[field] = amount
    }
    if (result.budget.min != null && result.budget.max != null && result.budget.min > result.budget.max) {
      throw new ApiError(400, 'INVALID_BUDGET', 'budget.min cannot exceed budget.max.')
    }
  }
  if (input.bhk != null) {
    const bhk = Number(input.bhk)
    if (!Number.isInteger(bhk) || bhk < 1 || bhk > 20) throw new ApiError(400, 'INVALID_BHK', 'bhk must be a whole number from 1 to 20.')
    result.bhk = bhk
  }
  if (input.propertyType != null) result.propertyType = parseEnumParam({ propertyType: input.propertyType }, 'propertyType', propertyTypes)
  if (input.purpose != null) result.purpose = parseEnumParam({ purpose: input.purpose }, 'purpose', purposes)
  if (input.timeline != null) result.timeline = parseEnumParam({ timeline: input.timeline }, 'timeline', ['Immediate', '1-3 months', '3-6 months', '6+ months', 'Undecided'])
  if (input.preferences != null) {
    if (!Array.isArray(input.preferences) || input.preferences.length > 20 || input.preferences.some((item) => typeof item !== 'string' || item.length > 140)) {
      throw new ApiError(400, 'INVALID_PREFERENCES', 'preferences must be an array of at most 20 short strings.')
    }
    result.preferences = input.preferences.map((item) => item.trim()).filter(Boolean)
  }
  return result
}

function qualificationPayload(value) {
  return {
    score: value.score,
    qualificationStatus: value.qualificationStatus,
    leadStatus: value.leadStatus,
    complete: value.complete,
    missingFields: value.missingFields,
  }
}

function publicProperty(property) {
  return {
    id: property._id.toString(),
    referenceCode: property.referenceCode,
    title: property.title,
    price: property.price,
    currency: property.currency,
    location: property.location,
    bhk: property.bhk,
    propertyType: property.propertyType,
    availability: property.availability,
  }
}

function safeProviderQuestion(response, field) {
  try {
    const payload = JSON.parse(response)
    const question = payload.question
    return payload.field === field
      && typeof question === 'string'
      && question.length >= 8 && question.length <= 240
      && question.trim() === question
      && /[?\u0964]$/.test(question)
      && !/\d|\u20b9|\$|\b(found|available|price|property|properties|recommend|booking|booked|confirmed|broker|notified|address)\b/i.test(question)
  } catch {
    return false
  }
}

async function requestClarification(llm, conversation, requirements, language) {
  const field = !requirements.preferredLocation ? 'location'
    : requirements.budget?.max == null && requirements.budget?.min == null ? 'budget'
      : !requirements.bhk && !requirements.propertyType ? 'propertyRequirement'
        : !requirements.purpose ? 'purpose'
          : !requirements.timeline || requirements.timeline === 'Undecided' ? 'timeline'
            : !requirements.phone ? 'contact' : 'other'
  if (!llm.isConfigured || field === 'other') return { text: responses.questionForMissing(requirements, language) }
  try {
    const messages = conversation.messages.slice(-8).map((item) => ({
      role: item.sender === 'Customer' ? 'user' : 'assistant', content: item.content,
    }))
    const generated = await llm.generateText({
      systemPrompt: prompts.assistant + '\nAsk one short follow-up question about only ' + field + ' in the customer language. Do not assert facts or mention property data, price, availability, brokers, notifications, or bookings. Return a JSON object with keys field and question only.',
      messages,
    })
    const response = JSON.parse(generated)
    const question = response.question
    const safe = JSON.stringify({ field, question })
    if (!safeProviderQuestion(safe, field)) throw new Error('AI provider returned an invalid clarification.')
    return { text: question }
  } catch (error) {
    return { text: responses.questionForMissing(requirements, language), error }
  }
}

function createAiOrchestrator({ llm = createLlmService(), propertyMatcher = findRecommendations, visitCreator = createVisit } = {}) {
  async function openSession(body) {
    if (body.conversationId) return { conversation: await getSession(body.conversationId, body.sessionToken) }
    return createSession(body.channel || 'Website')
  }

  async function saveMessage(conversation, direction, content) {
    await appendMessage(conversation, {
      direction,
      sender: direction === 'Inbound' ? 'Customer' : 'Assistant',
      content,
    })
  }

  async function saveHandoff(conversation, reason, language, responseMessage) {
    const handoff = recordHandoff(conversation, reason)
    const message = responseMessage || responses.handoffReply(language, handoff.reason)
    await saveMessage(conversation, 'Outbound', message)
    await conversation.save()
    return { message, handoff: publicHandoff(handoff) }
  }

  async function chat(body) {
    validateChatBody(body)
    const { conversation, sessionToken } = await openSession(body)
    const detected = extractMessageIntent(body.message)
    const incoming = detected.requirements
    if (incoming.selectedPropertyRef) {
      const property = await findPublishedProperty({ referenceCode: incoming.selectedPropertyRef })
      if (property) incoming.selectedProperty = property._id
    }
    const current = conversation.aiRequirements?.toObject?.() || conversation.aiRequirements || {}
    const requirements = mergeRequirements(current, incoming)
    conversation.aiRequirements = requirements
    await saveMessage(conversation, 'Inbound', body.message.trim())
    const synced = await syncLead(conversation, requirements)
    const responseBase = {
      conversationId: conversation._id.toString(),
      ...(sessionToken ? { sessionToken } : {}),
      qualification: synced.lead ? qualificationPayload(synced.qualification) : null,
    }

    if (detected.handoffReason) {
      return { ...responseBase, ...(await saveHandoff(conversation, detected.handoffReason, detected.language)) }
    }

    if (detected.wantsVisit) {
      const property = requirements.selectedProperty
        ? await findPublishedProperty({ propertyId: requirements.selectedProperty.toString() })
        : await findPublishedProperty({ referenceCode: requirements.selectedPropertyRef })
      if (requirements.selectedPropertyRef && !property) {
        return { ...responseBase, ...(await saveHandoff(conversation, 'Selected listing is no longer available', detected.language)) }
      }
      if (property) requirements.selectedProperty = property._id
      const attempt = await visitCreator({ requirements, lead: synced.lead, property })
      if (attempt.created) {
        const message = 'Your visit request for ' + property.referenceCode + ' was submitted successfully. Its current status is ' + attempt.visit.bookingStatus + '; broker confirmation is still pending.'
        await saveMessage(conversation, 'Outbound', message)
        await conversation.save()
        return { ...responseBase, message, siteVisit: attempt.visit }
      }
      const message = responses.visitMissingReply(attempt.missing, detected.language)
      await saveMessage(conversation, 'Outbound', message)
      await conversation.save()
      return { ...responseBase, message, missingFields: attempt.missing }
    }

    const canSearch = Boolean(requirements.preferredLocation && (requirements.budget?.max != null || requirements.budget?.min != null))
    if (canSearch) {
      const matches = await propertyMatcher(requirements)
      if (!matches.data.length) {
        const noMatchReply = responses.noPropertyReply(detected.language)
        return {
          ...responseBase,
          ...(await saveHandoff(conversation, 'No published available property matches the collected requirements', detected.language, noMatchReply)),
          recommendations: [],
        }
      }
      const recommendations = matches.data.map(publicProperty)
      const message = responses.formatRecommendations(matches.data, detected.language)
      await saveMessage(conversation, 'Outbound', message)
      await conversation.save()
      return { ...responseBase, message, recommendations }
    }

    const answer = await requestClarification(llm, conversation, requirements, detected.language)
    if (answer.error) {
      return { ...responseBase, ...(await saveHandoff(conversation, 'AI response provider failed or timed out; human review requested', detected.language)) }
    }
    await saveMessage(conversation, 'Outbound', answer.text)
    await conversation.save()
    return { ...responseBase, message: answer.text }
  }

  async function qualifyLead(body) {
    assertAllowedFields(body, ['conversationId', 'sessionToken'])
    const conversation = await getSession(body.conversationId, body.sessionToken)
    const requirements = conversation.aiRequirements?.toObject?.() || conversation.aiRequirements || {}
    const synced = await syncLead(conversation, requirements)
    await conversation.save()
    const qualification = qualificationPayload(synced.qualification)
    return { leadId: synced.lead?._id.toString() || null, persisted: Boolean(synced.lead), ...qualification }
  }

  async function recommendProperties(body) {
    assertAllowedFields(body, ['requirements'])
    const requirements = sanitizeRequirements(body.requirements)
    const result = await propertyMatcher(requirements)
    return {
      recommendations: result.data.map(publicProperty),
      pagination: result.pagination,
      message: result.data.length ? undefined : 'No published available properties match these requirements.',
    }
  }

  async function bookSiteVisit(body) {
    assertAllowedFields(body, ['conversationId', 'sessionToken', 'propertyId', 'propertyRef', 'visitDate', 'visitTime', 'timeZone', 'name', 'phone', 'email'])
    const conversation = await getSession(body.conversationId, body.sessionToken)
    const current = conversation.aiRequirements?.toObject?.() || conversation.aiRequirements || {}
    const explicit = {}
    for (const field of ['name', 'phone', 'email']) {
      if (body[field] != null) explicit[field] = String(body[field]).trim()
    }
    if (body.visitDate != null) explicit.visitDate = validateVisitDate(body.visitDate)
    if (body.visitTime != null) explicit.visitTime = validateVisitTime(body.visitTime)
    if (body.propertyRef != null) explicit.selectedPropertyRef = String(body.propertyRef).trim().toUpperCase()
    if (body.propertyId != null) explicit.selectedProperty = parseObjectId(body.propertyId, 'propertyId')
    conversation.aiRequirements = mergeRequirements(current, explicit)
    const requirements = conversation.aiRequirements.toObject()
    const synced = await syncLead(conversation, requirements)
    const property = await findPublishedProperty({
      propertyId: requirements.selectedProperty?.toString(),
      referenceCode: requirements.selectedPropertyRef,
    })
    if (requirements.selectedPropertyRef && !property) {
      const result = await saveHandoff(conversation, 'Selected listing is no longer available', 'en')
      return { created: false, ...result }
    }
    const attempt = await visitCreator({ requirements, lead: synced.lead, property, timeZone: body.timeZone || 'Asia/Kolkata' })
    if (!attempt.created) {
      await conversation.save()
      return { created: false, missingFields: attempt.missing }
    }
    const message = 'Your visit request for ' + property.referenceCode + ' was submitted successfully. Its current status is ' + attempt.visit.bookingStatus + '; broker confirmation is still pending.'
    await saveMessage(conversation, 'Outbound', message)
    await conversation.save()
    return { created: true, siteVisit: attempt.visit, message }
  }

  async function handoff(body) {
    assertAllowedFields(body, ['conversationId', 'sessionToken', 'reason'])
    if (typeof body.reason !== 'string' || !body.reason.trim() || body.reason.trim().length > 500) {
      throw new ApiError(400, 'INVALID_HANDOFF_REASON', 'reason must contain 1 to 500 characters.')
    }
    const conversation = await getSession(body.conversationId, body.sessionToken)
    const lastText = conversation.messages.at(-1)?.content || ''
    const language = extractMessageIntent(lastText).language
    return { conversationId: conversation._id.toString(), ...(await saveHandoff(conversation, body.reason, language)) }
  }

  return { chat, qualifyLead, recommendProperties, bookSiteVisit, handoff }
}

module.exports = { createAiOrchestrator, sanitizeRequirements, qualificationPayload }
