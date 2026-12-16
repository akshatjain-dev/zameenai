const { createHash } = require('node:crypto')
const Lead = require('../models/Lead')
const KippsLeadDeduplication = require('../models/KippsLeadDeduplication')
const config = require('../config/env')
const ApiError = require('../utils/api-error')
const { assertAllowedFields, assertNestedObject } = require('../utils/request')
const { evaluateLead } = require('../ai/services/lead-qualification')

const requestFields = [
  'name', 'phone', 'email', 'purpose', 'city', 'budget', 'propertyType', 'bhk', 'notes',
]
const budgetFields = ['min', 'max']

function requiredString(value, field, maxLength) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new ApiError(400, 'INVALID_LEAD', `${field} must be a non-empty string of at most ${maxLength} characters.`)
  }
  return value.trim()
}

function validatePhone(value) {
  const phone = requiredString(value, 'phone', 30)
  if (!/^\+?[\d\s().-]+$/.test(phone)) {
    throw new ApiError(400, 'INVALID_LEAD', 'phone contains unsupported characters.')
  }
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) {
    throw new ApiError(400, 'INVALID_LEAD', 'phone must contain 7 to 15 digits.')
  }
  return phone
}

function validateBudget(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'INVALID_LEAD', 'budget must be an object with min and/or max.')
  }
  assertAllowedFields(value, budgetFields)
  const budget = {}
  for (const field of budgetFields) {
    if (value[field] === undefined) continue
    if (typeof value[field] !== 'number' || !Number.isFinite(value[field]) || value[field] < 0) {
      throw new ApiError(400, 'INVALID_LEAD', `budget.${field} must be a finite non-negative number.`)
    }
    budget[field] = value[field]
  }
  if (Object.keys(budget).length === 0) {
    throw new ApiError(400, 'INVALID_LEAD', 'At least one of budget.min or budget.max is required.')
  }
  if (budget.min != null && budget.max != null && budget.min > budget.max) {
    throw new ApiError(400, 'INVALID_LEAD', 'budget.min cannot exceed budget.max.')
  }
  return budget
}

function validateRequest(body) {
  assertAllowedFields(body, requestFields)
  assertNestedObject(body, 'budget', budgetFields)

  const name = requiredString(body.name, 'name', 100)
  const phone = validatePhone(body.phone)
  const city = requiredString(body.city, 'city', 160)

  if (!['Buy', 'Rent'].includes(body.purpose)) {
    throw new ApiError(400, 'INVALID_LEAD', 'purpose must be Buy or Rent.')
  }

  const budget = validateBudget(body.budget)
  const propertyTypes = Lead.schema.path('propertyType').enumValues
  if (!propertyTypes.includes(body.propertyType)) {
    throw new ApiError(400, 'INVALID_LEAD', 'propertyType must be a supported property preference.')
  }

  let email
  if (body.email != null && body.email !== '') {
    email = requiredString(body.email, 'email', 254).toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, 'INVALID_LEAD', 'email must be a valid email address.')
    }
  }

  let bhk
  if (body.bhk != null) {
    if (!Number.isInteger(body.bhk) || body.bhk < 1 || body.bhk > 20) {
      throw new ApiError(400, 'INVALID_LEAD', 'bhk must be a whole number from 1 to 20.')
    }
    bhk = body.bhk
  }

  let notes
  if (body.notes != null) {
    if (typeof body.notes !== 'string' || body.notes.trim().length > 3000) {
      throw new ApiError(400, 'INVALID_LEAD', 'notes must be a string of at most 3000 characters.')
    }
    notes = body.notes.trim()
  }

  return {
    name,
    phone,
    ...(email ? { email } : {}),
    purpose: body.purpose,
    city,
    budget,
    propertyType: body.propertyType,
    ...(bhk != null ? { bhk } : {}),
    ...(notes ? { notes } : {}),
  }
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex')
}

function publicLead(lead) {
  const result = lead.toObject()
  delete result.integrationIdempotencyKeyHash
  delete result.integrationRequestHash
  return result
}

async function create(body, idempotencyKey, source) {
  const useKippsFallback = source === 'WhatsApp' && idempotencyKey == null
  if (!useKippsFallback && (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey))) {
    throw new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key must be 16 to 128 URL-safe characters.')
  }

  const requestBody = source === 'WhatsApp' && typeof body?.budget === 'number'
    ? { ...body, budget: { max: body.budget } }
    : body
  const input = validateRequest(requestBody)
  const qualification = evaluateLead({
    phone: input.phone,
    budget: input.budget,
    preferredLocation: input.city,
    propertyType: input.propertyType,
    bhk: input.bhk,
    purpose: input.purpose,
  })
  if (qualification.qualificationStatus !== 'Qualified') {
    throw new ApiError(422, 'LEAD_NOT_QUALIFIED', 'The submitted requirements are not sufficient to qualify this lead.')
  }

  const normalizedRequest = { ...input, source }
  const requestHash = digest(JSON.stringify(normalizedRequest))
  const fallbackFingerprintHash = useKippsFallback
    ? digest(JSON.stringify({
      phone: input.phone.replace(/\D/g, ''),
      purpose: input.purpose.toLowerCase(),
      city: input.city.toLocaleLowerCase('en-IN'),
      budget: { min: input.budget.min ?? null, max: input.budget.max ?? null },
      propertyType: input.propertyType,
      bhk: input.bhk ?? null,
    }))
    : null
  const keyHash = useKippsFallback ? null : digest(idempotencyKey)
  const leadPayload = {
    name: input.name,
    phone: input.phone,
    ...(input.email ? { email: input.email } : {}),
    purpose: input.purpose,
    preferredLocation: input.city,
    budget: input.budget,
    propertyType: input.propertyType,
    ...(input.bhk != null ? { bhk: input.bhk } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
    source,
    status: qualification.leadStatus,
    qualification: {
      status: qualification.qualificationStatus,
      score: qualification.score,
      budgetConfirmed: qualification.budgetConfirmed,
      timeline: qualification.timeline,
    },
    ...(keyHash ? { integrationIdempotencyKeyHash: keyHash } : {}),
    integrationRequestHash: requestHash,
  }

  if (useKippsFallback) {
    const now = new Date()
    const candidateLeadId = new Lead()._id
    let reservation
    try {
      reservation = await KippsLeadDeduplication.findOneAndUpdate(
        { fingerprintHash: fallbackFingerprintHash, expiresAt: { $lte: now } },
        {
          $set: {
            lead: candidateLeadId,
            expiresAt: new Date(now.getTime() + config.kippsLeadDedupWindowMs),
          },
        },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
      )
    } catch (error) {
      if (error.code !== 11000) throw error
      reservation = await KippsLeadDeduplication.findOne({ fingerprintHash: fallbackFingerprintHash })
      if (!reservation || reservation.expiresAt <= now) {
        // An expired reservation may have been claimed or removed between the upsert and read.
        return create(body, undefined, source)
      }
    }

    const replayed = !reservation.lead.equals(candidateLeadId)
    const fallbackLeadPayload = {
      _id: reservation.lead,
      ...leadPayload,
      integrationIdempotencyKeyHash: digest(`kipps-fallback:${fallbackFingerprintHash}:${reservation.lead}`),
    }
    let lead
    try {
      lead = await Lead.findOneAndUpdate(
        { _id: reservation.lead },
        { $setOnInsert: fallbackLeadPayload },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: false },
      ).select('+integrationRequestHash')
    } catch (error) {
      if (error.code !== 11000) throw error
      lead = await Lead.findById(reservation.lead).select('+integrationRequestHash')
      if (!lead) throw error
    }
    return { lead: publicLead(lead), replayed }
  }

  try {
    const lead = await Lead.create(leadPayload)
    return { lead: publicLead(lead), replayed: false }
  } catch (error) {
    if (error.code !== 11000) throw error

    const existing = await Lead.findOne({ integrationIdempotencyKeyHash: keyHash })
      .select('+integrationRequestHash')
    if (!existing) throw error
    if (existing.integrationRequestHash !== requestHash) {
      throw new ApiError(409, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key was already used with a different request.')
    }
    return { lead: publicLead(existing), replayed: true }
  }
}

module.exports = { create }
