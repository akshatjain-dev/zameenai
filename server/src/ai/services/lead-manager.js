const Lead = require('../../models/Lead')
const config = require('../../config/env')
const { evaluateLead } = require('./lead-qualification')

const sourceForChannel = { Website: 'Website', WhatsApp: 'WhatsApp', Phone: 'Manual', Email: 'Website', Other: 'Other' }

function mergeNotes(existing, preferences = []) {
  const additions = preferences.length ? `Customer preferences: ${preferences.join(', ')}` : ''
  if (!additions) return existing
  const lines = new Set(String(existing || '').split('\n').filter(Boolean))
  lines.add(additions)
  return [...lines].join('\n').slice(0, 3000)
}

async function syncLead(conversation, requirements, { allowCreate = !config.isProduction } = {}) {
  let lead = conversation.lead ? await Lead.findById(conversation.lead) : null
  if (!lead && requirements.phone && allowCreate) {
    lead = new Lead({
      phone: requirements.phone,
      source: sourceForChannel[conversation.channel] || 'Other',
      purpose: requirements.purpose || 'Other',
      propertyType: requirements.propertyType || 'Other',
    })
  }
  if (!lead) return { lead: null, qualification: evaluateLead(requirements) }

  for (const field of ['name', 'phone', 'email', 'preferredLocation', 'propertyType', 'bhk', 'purpose']) {
    if (requirements[field] != null) lead[field] = requirements[field]
  }
  if (requirements.budget) {
    lead.budget = { ...(lead.budget?.toObject?.() || lead.budget || {}), ...requirements.budget }
  }
  lead.notes = mergeNotes(lead.notes, requirements.preferences)
  const qualification = evaluateLead({ ...requirements, phone: requirements.phone || lead.phone })
  lead.qualification = {
    status: qualification.qualificationStatus,
    score: qualification.score,
    budgetConfirmed: qualification.budgetConfirmed,
    timeline: qualification.timeline,
  }
  if (qualification.leadStatus === 'Qualified' && ['New', 'Qualified'].includes(lead.status)) {
    lead.status = 'Qualified'
  }
  await lead.save()
  conversation.lead = lead._id
  return { lead, qualification }
}

module.exports = { syncLead }
