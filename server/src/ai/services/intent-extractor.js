const units = 'crores?|cr|\\u0915\\u0930\\u094b\\u0921|lakhs?|lacs?|lac|\\u0932\\u093e\\u0916|\\u0939\\u091c\\u093c\\u093e\\u0930|\\u0939\\u091c\\u093e\\u0930|thousand|k|l(?![a-z])'
const propertyTypes = [
  { value: 'Apartment', pattern: /\b(apartment|flat)\b|\u092b\u094d\u0932\u0948\u091f|\u0905\u092a\u093e\u0930\u094d\u091f\u092e\u0947\u0902\u091f/iu },
  { value: 'Villa', pattern: /\bvilla\b|\u0935\u093f\u0932\u093e/iu },
  { value: 'Plot', pattern: /\bplot\b|\u092a\u094d\u0932\u0949\u091f|\u091c\u092e\u0940\u0928/iu },
  { value: 'Independent House', pattern: /\bindependent\s+house\b|\bhouse\b|\u092e\u0915\u093e\u0928/iu },
]

function amountInRupees(numberText, unitText = '') {
  const amount = Number(numberText.replaceAll(',', ''))
  if (!Number.isFinite(amount)) return undefined
  const unit = unitText.toLocaleLowerCase()
  if (/crore|^cr$|\u0915\u0930\u094b\u0921/u.test(unit)) return Math.round(amount * 10000000)
  if (/lakh|lac|\u0932\u093e\u0916/u.test(unit)) return Math.round(amount * 100000)
  if (/^l$/u.test(unit)) return Math.round(amount * 100000)
  if (/thousand|^k$|\u0939\u091c\u093c\u093e\u0930|\u0939\u091c\u093e\u0930/u.test(unit)) return Math.round(amount * 1000)
  return Math.round(amount)
}

function extractBudget(text) {
  const range = new RegExp('(\\d[\\d,]*(?:\\.\\d+)?)\\s*(' + units + ')?\\s*(?:-|to|and|\\u0938\\u0947)\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(' + units + ')', 'iu').exec(text)
  if (range) {
    const commonUnit = range[4] || range[2]
    let min = amountInRupees(range[1], range[2] || commonUnit)
    let max = amountInRupees(range[3], range[4] || commonUnit)
    if (min > max) return {}
    return { min, max }
  }
  const amountPattern = new RegExp('(\\u20b9|rs\\.?|inr|rupees?|\\u0930\\u0941\\u092a\\u092f\\u0947|\\u0930\\u0941\\u092a\\u090f)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(' + units + ')?', 'giu')
  let selected
  for (const match of text.matchAll(amountPattern)) {
    const marker = match[1]
    const unit = match[3]
    const context = text.slice(Math.max(0, match.index - 20), match.index + match[0].length + 20)
    const mentionsBudget = /budget|price|under|below|upto|up to|maximum|max|\u0915\u092e|\u0924\u0915|\u092c\u091c\u091f|\u0915\u0940\u092e\u0924|\u20b9|\brs\b|\binr\b|\u0930\u0941\u092a\u092f\u0947|\u0930\u0941\u092a\u090f/iu.test(context)
    if (!unit && !marker && !mentionsBudget) continue
    const amount = amountInRupees(match[2], unit)
    if (amount > 0) selected = amount
  }
  return selected ? { max: selected } : {}
}

function extractName(text) {
  const patterns = [
    /\b(?:my name is|i am|i'm|this is)\s+([A-Za-z][A-Za-z.' -]{1,55})/i,
    /\u092e\u0947\u0930\u093e\s+\u0928\u093e\u092e\s+(?:\u0939\u0948\s+)?([\u0900-\u097f ]{2,55})/u,
    /\b(?:mera naam)\s+([A-Za-z][A-Za-z' -]{1,55})/i,
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (!match) continue
    const candidate = match[1].split(/[.,!?]/)[0].split(/\s+(?:and|but|i am looking|looking for|mujhe|hai)\b/i)[0]
      .trim().replace(/[.,!?]+$/, '').replace(/\s+(?:hai|\u0939\u0948)$/iu, '').slice(0, 100)
    if (/^(?:looking|exploring|searching|interested|seeking|planning|want|need|buying|renting)\b/i.test(candidate)) continue
    return candidate
  }
  return undefined
}

function extractPhone(text) {
  const mentionsPhone = /phone|mobile|number|call|contact|\u0928\u0902\u092c\u0930|\u092b\u094b\u0928|\u092e\u094b\u092c\u093e\u0907\u0932/iu.test(text)
  const candidates = text.match(/\+?\d[\d\s().-]{5,}\d/g) || []
  const candidate = candidates.map((value) => ({ value: value.trim(), digits: value.replace(/\D/g, '').length }))
    .find(({ value, digits }) => {
      if (!(digits >= 10 && digits <= 15 || mentionsPhone && digits >= 7 && digits <= 15)) return false
      const index = text.indexOf(value)
      const context = text.slice(Math.max(0, index - 18), index + value.length + 18)
      return !/(budget|price|under|below|lakh|lac|crore|\\u20b9|\\brs\\b|\\binr\\b)/i.test(context)
    })
  return candidate?.value
}

function extractLocation(text) {
  const stop = '(?:under|below|upto|up to|with|and|for|buy|rent|budget|around|near|chahiye|is|\\d+\\s*(?:bhk|bedroom)|\\u092e\\u0947\\u0902|\\u0915\\u0947 \\u0932\\u093f\\u090f|\\u092c\\u091c\\u091f|\\u0924\\u0915)'
  const patterns = [
    new RegExp("\\b(?:in|at|near|around|location|city)\\s+(?:is\\s+)?([A-Za-z][A-Za-z .'-]{1,60}?)(?:,\\s*([A-Za-z][A-Za-z .'-]{1,40}))?(?=\\s+" + stop + "\\b|[;.!?]|$)", 'i'),
    /([A-Za-z][A-Za-z .'-]{1,55})\s+(?:mein|me|ke paas)\b/i,
    /([\u0900-\u097f ]{2,40})\s+(?:\u092e\u0947\u0902|\u0915\u0947 \u092a\u093e\u0938)/u,
    /(?:\u0936\u0939\u0930|\u0907\u0932\u093e\u0915\u093e|\u0932\u094b\u0915\u0947\u0936\u0928|\u091c\u0917\u0939)\s*(?:\u092e\u0947\u0902|:)?\s*([\u0900-\u097fA-Za-z .'-]{2,55})/u,
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (!match) continue
    const value = [match[1], match[2]].filter(Boolean).map((part) => part.trim()).join(', ')
      .replace(/^(?:\u092e\u0941\u091d\u0947|\u092e\u0948\u0902|\u092e\u0947\u0930\u093e|\u0939\u092e\u0947\u0902)\s*/u, '')
      .replace(/^(?:mujhe|hume|main|mai)\s+/i, '')
      .replace(/^(?:\d+\s*)?(?:bhk|bed(?:room)?s?)\s+/i, '')
      .replace(/\s+(?:hai|chahiye)$/i, '').replace(/[.,!?]+$/, '')
    if (value.length > 1 && !/^\d+\s*(?:bhk|bedroom)/i.test(value)) return value.slice(0, 160)
  }
  return undefined
}

function detectLanguage(text) {
  if (/[\u0900-\u097f]/u.test(text)) return 'hi'
  if (/\b(kya|hai|hain|chahiye|mujhe|mera|mein|me|ka|ki|ke|lena|kharid|kiraye|batao|nahi)\b/i.test(text)) return 'hinglish'
  return 'en'
}

function kolkataDate(now = new Date(), offsetDays = 0) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]))
  const date = new Date(parts.year + '-' + parts.month + '-' + parts.day + 'T00:00:00.000Z')
  date.setUTCDate(date.getUTCDate() + offsetDays)
  return date.toISOString().slice(0, 10)
}

function extractMessageIntent(text, { now = new Date() } = {}) {
  const message = String(text || '').trim()
  const language = detectLanguage(message)
  const requirements = {}
  const name = extractName(message)
  const phone = extractPhone(message)
  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(message)?.[0]
  const budget = extractBudget(message)
  const location = extractLocation(message)
  const bhk = /\b(1[0-9]|20|[1-9])\s*(?:bhk|bed(?:room)?s?|bedroom|\u092c\u0947\u0921\u0930\u0942\u092e|\u092c\u0940\u090f\u091a\u0915\u0947)\b/iu.exec(message)
  const propertyType = propertyTypes.find(({ pattern }) => pattern.test(message))
  const dateMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(message)
    || (() => {
      const dayFirst = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(message)
      return dayFirst && { 1: dayFirst[0], 2: dayFirst[1], 3: dayFirst[2], 4: dayFirst[3], index: dayFirst.index }
    })()
  const visitDate = dateMatch
    ? (dateMatch[0].includes('-') ? dateMatch[1] : dateMatch[4] + '-' + dateMatch[3].padStart(2, '0') + '-' + dateMatch[2].padStart(2, '0'))
    : /\b(tomorrow|tmrw)\b/i.test(message) ? kolkataDate(now, 1) : undefined
  const timeMatch = /\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b|\b([01]\d|2[0-3]):([0-5]\d)\b/i.exec(message)
  let visitTime
  if (timeMatch?.[4]) visitTime = timeMatch[4] + ':' + timeMatch[5]
  else if (timeMatch) {
    let hour = Number(timeMatch[1]) % 12
    if (timeMatch[3].toLowerCase() === 'pm') hour += 12
    visitTime = String(hour).padStart(2, '0') + ':' + (timeMatch[2] || '00')
  }
  const selectedPropertyRef = /\b(?:ref(?:erence)?(?:\s*(?:code|no\.?))?\s*[:#-]?\s*)?([A-Z]{2,10}-[A-Z0-9-]{2,30})\b/i.exec(message)?.[1]?.toUpperCase()

  if (name) requirements.name = name
  if (phone) requirements.phone = phone
  if (email) requirements.email = email
  if (Object.keys(budget).length) requirements.budget = budget
  if (location) {
    requirements.preferredLocation = location
    const parts = location.split(/,|\s+-\s+/).map((part) => part.trim()).filter(Boolean)
    if (parts.length > 1) {
      requirements.locality = parts[0]
      requirements.city = parts.at(-1)
    } else requirements.city = location
  }
  if (bhk) requirements.bhk = Number(bhk[1])
  if (propertyType) requirements.propertyType = propertyType.value
  if (visitDate) requirements.visitDate = visitDate
  if (visitTime) requirements.visitTime = visitTime
  if (selectedPropertyRef) requirements.selectedPropertyRef = selectedPropertyRef
  if (/\b(buy|purchase|buying)\b|\u0916\u0930\u0940\u0926|\u0916\u0930\u0940\u0926\u0928\u093e|kharid/iu.test(message)) requirements.purpose = 'Buy'
  else if (/\b(rent|rental|lease)\b|\u0915\u093f\u0930\u093e\u092f|kiraye/iu.test(message)) requirements.purpose = 'Rent'

  if (/immediate|asap|right away|this month|\u0924\u0941\u0930\u0902\u0924|\u091c\u0932\u094d\u0926\u0940|\u0905\u092d\u0940|jaldi/iu.test(message)) requirements.timeline = 'Immediate'
  else if (/1\s*(?:-|to)\s*3\s*months?|1\s*-\s*3\s*\u092e\u0939\u0940\u0928\u0947/iu.test(message)) requirements.timeline = '1-3 months'
  else if (/3\s*(?:-|to)\s*6\s*months?/i.test(message)) requirements.timeline = '3-6 months'
  else if (/6\s*\+?\s*months?/i.test(message)) requirements.timeline = '6+ months'

  const preferenceWords = [
    ['furnished', /furnished|\u0938\u0941\u0938\u091c\u094d\u091c\u093f\u0924/iu],
    ['parking', /parking|\u092a\u093e\u0930\u094d\u0915\u093f\u0902\u0917/iu],
    ['lift', /\blift\b|elevator|\u0932\u093f\u092b\u094d\u091f/iu],
    ['garden', /garden|\u092c\u0917\u0940\u091a\u093e/iu],
    ['balcony', /balcony|\u092c\u093e\u0932\u0915\u0928\u0940/iu],
    ['pet-friendly', /pet.?friendly|\u092a\u093e\u0932\u0924\u0942/iu],
  ]
  const preferences = preferenceWords.filter(([, pattern]) => pattern.test(message)).map(([value]) => value)
  if (preferences.length) requirements.preferences = preferences

  const wantsVisit = /site\s*visit|visit\s+(?:the\s+)?property|view\s+(?:the\s+)?property|\u0926\u0947\u0916\u0928\u0947 \u091c\u093e\u0928\u093e|\u0938\u093e\u0907\u091f \u0935\u093f\u091c\u093f\u091f|\u0918\u0930 \u0926\u0947\u0916\u0928\u093e|property dekh/iu.test(message)
  const handoffReason = /\b(human|real person|broker|agent|representative|talk to someone)\b|\u0907\u0902\u0938\u093e\u0928|\u0935\u094d\u092f\u0915\u094d\u0924\u093f|\u092c\u094d\u0930\u094b\u0915\u0930|\u090f\u091c\u0947\u0902\u091f|\u0915\u093f\u0938\u0940 \u0938\u0947 \u092c\u093e\u0924|broker se baat/iu.test(message)
    ? 'Customer requested a human broker'
    : /\b(complaint|fraud|cheated|problem|issue|angry)\b|\u0936\u093f\u0915\u093e\u092f\u0924|\u0927\u094b\u0916\u093e|\u0938\u092e\u0938\u094d\u092f\u093e|\u092a\u0930\u0947\u0936\u093e\u0928\u0940/iu.test(message)
      ? 'Customer complaint requires human review'
      : /\b(negotiate|negotiation|discount|final price|deal)\b|\u092e\u094b\u0932\u092d\u093e\u0935|\u0915\u0940\u092e\u0924 \u0915\u092e|\u0921\u093f\u0938\u094d\u0915\u093e\u0909\u0902\u091f/iu.test(message)
        ? 'Complex negotiation requires a broker'
        : undefined

  return { language, requirements, wantsVisit, handoffReason }
}

function mergeRequirements(current = {}, incoming = {}) {
  const merged = { ...current, ...incoming }
  if (current.budget || incoming.budget) merged.budget = { ...(current.budget || {}), ...(incoming.budget || {}) }
  if (current.preferences || incoming.preferences) {
    merged.preferences = [...new Set([...(current.preferences || []), ...(incoming.preferences || [])])].slice(0, 20)
  }
  return merged
}

module.exports = { extractMessageIntent, mergeRequirements, detectLanguage, extractBudget, extractLocation }
