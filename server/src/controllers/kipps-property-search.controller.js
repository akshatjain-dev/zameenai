const asyncHandler = require('../utils/async-handler')
const properties = require('../services/properties.service')

const propertyTypes = ['Apartment', 'Villa', 'Plot', 'Independent House', 'Commercial', 'Other']
const propertyTypeAliases = new Map([
  ['flat', 'Apartment'],
  ['apartment', 'Apartment'],
  ['land', 'Plot'],
  ['zameen', 'Plot'],
  ['jameen', 'Plot'],
  ['plot', 'Plot'],
  ['house', 'Independent House'],
  ['kothi', 'Independent House'],
  ['ghar', 'Independent House'],
  ['shop', 'Commercial'],
  ['office', 'Commercial'],
  ['dukaan', 'Commercial'],
])
const acceptedQueryKeys = new Set(['preferredLocation', 'budgetMin', 'budgetMax', 'bhk', 'propertyType'])
const missingNumberValues = new Set(['', 'null', 'undefined', 'none', '0'])
const demoDisclaimer = 'Ye hackathon testing ke liye synthetic DEMO listing hai. Ye verified real-world property nahi hai.'

function firstString(query, key, notes) {
  const value = query[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') {
    notes.push(`${key} was ignored because it was repeated or not a single string.`)
    return undefined
  }
  const trimmed = value.trim()
  return trimmed || undefined
}

function parseNumericFilter(query, key, notes, { integer = false } = {}) {
  const raw = firstString(query, key, notes)
  if (raw === undefined || missingNumberValues.has(raw.toLowerCase())) return undefined
  const value = Number(raw)
  const valid = Number.isFinite(value) && value > 0 && (!integer || Number.isInteger(value))
  if (!valid) {
    notes.push(`${key} was ignored because it is not a valid${integer ? ' whole' : ''} positive number.`)
    return undefined
  }
  if (integer && value > 20) {
    notes.push(`${key} was ignored because it is outside the supported range.`)
    return undefined
  }
  return value
}

function normalizePropertyType(value) {
  if (!value) return undefined
  const normalized = value.toLocaleLowerCase()
  const alias = propertyTypeAliases.get(normalized)
  if (alias) return alias
  return propertyTypes.find((type) => type.toLocaleLowerCase() === normalized)
}

function buildFilters(query, notes) {
  const filters = {}
  const location = firstString(query, 'preferredLocation', notes)
  if (location) {
    const parts = location.split(',').map((part) => part.trim()).filter(Boolean)
    if (location.length > 100 || parts.length === 0) {
      notes.push('preferredLocation was ignored because it must be a locality, city, or locality and city pair.')
    } else {
      if (parts.length > 2) {
        notes.push('preferredLocation had extra parts; only the locality and city were used.')
      }
      filters.preferredLocation = parts.slice(0, 2).join(', ')
    }
  }

  let budgetMin = parseNumericFilter(query, 'budgetMin', notes)
  let budgetMax = parseNumericFilter(query, 'budgetMax', notes)
  if (budgetMin !== undefined && budgetMax !== undefined && budgetMin > budgetMax) {
    notes.push('budgetMin and budgetMax were ignored because the minimum exceeds the maximum.')
    budgetMin = undefined
    budgetMax = undefined
  }
  if (budgetMin !== undefined) filters.budgetMin = budgetMin
  if (budgetMax !== undefined) filters.budgetMax = budgetMax

  const bhk = parseNumericFilter(query, 'bhk', notes, { integer: true })
  if (bhk !== undefined) filters.bhk = bhk

  const propertyType = firstString(query, 'propertyType', notes)
  if (propertyType) {
    const normalized = normalizePropertyType(propertyType)
    if (normalized) filters.propertyType = normalized
    else notes.push('propertyType was ignored because it is not a supported property type.')
  }

  return filters
}

function priceText(price) {
  const formatAmount = (value) => Number(value.toFixed(1)).toString()
  if (price >= 10000000) return `₹${formatAmount(price / 10000000)} crore`
  if (price >= 100000) return `₹${formatAmount(price / 100000)} lakh`
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(price)}`
}

function toCompactProperty(property) {
  const referenceCode = property.referenceCode || ''
  const description = property.description || ''
  return {
    propertyId: property._id.toString(),
    ref: referenceCode,
    title: property.title,
    type: property.propertyType,
    bhk: property.bhk,
    locality: property.location?.locality,
    city: property.location?.city,
    price_inr: property.price,
    price_text: priceText(property.price),
    is_demo: referenceCode.startsWith('DEMO-') || /synthetic/i.test(description),
  }
}

function traceQuery(query) {
  const safe = {}
  for (const [key, value] of Object.entries(query || {})) {
    if (!acceptedQueryKeys.has(key)) {
      safe[key] = '[ignored]'
    } else if (Array.isArray(value)) {
      safe[key] = '[repeated]'
    } else if (typeof value === 'string' && /(?:\+?\d[\d\s().-]{6,}\d)/.test(value)) {
      safe[key] = '[redacted]'
    } else {
      safe[key] = value
    }
  }
  return safe
}

function traceSearch(req, res, next) {
  if (process.env.TRACE_SEARCH !== '1') return next()
  const startedAt = Date.now()
  res.on('finish', () => {
    const bodyKeys = req.body && typeof req.body === 'object'
      ? Object.keys(req.body).map((key) => /(?:\+?\d[\d\s().-]{6,}\d)/.test(key) ? '[redacted]' : key)
      : []
    console.info('[kipps-property-search]', {
      method: req.method,
      path: req.path,
      query: traceQuery(req.query),
      contentType: req.get('content-type') || null,
      bodyKeys,
      status: res.statusCode,
      ms: Date.now() - startedAt,
    })
  })
  return next()
}

const search = asyncHandler(async (req, res) => {
  const notes = []
  const filters = buildFilters(req.query || {}, notes)
  if (Object.keys(filters).length === 0) {
    if (notes.length === 0) notes.push('Provide at least one supported search filter.')
    return res.status(200).json({ status: 'invalid_input', count: 0, filters_used: {}, notes, properties: [] })
  }

  try {
    const serviceFilters = Object.fromEntries(Object.entries(filters).map(([key, value]) => [
      key,
      typeof value === 'number' ? String(value) : value,
    ]))
    const result = await properties.match({ ...serviceFilters, limit: '5' })
    const listings = result.data.map(toCompactProperty)
    const response = {
      status: listings.length ? 'ok' : 'no_results',
      count: listings.length,
      filters_used: filters,
      notes,
      properties: listings,
    }
    if (listings.some((property) => property.is_demo)) response.demo_disclaimer = demoDisclaimer
    return res.status(200).json(response)
  } catch (error) {
    console.error('[kipps-property-search] search failed', {
      name: error?.name || 'Error',
    })
    return res.status(503).json({ status: 'error', message: 'search temporarily unavailable' })
  }
})

module.exports = { search, traceSearch }
