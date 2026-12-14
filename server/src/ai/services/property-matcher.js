const properties = require('../../services/properties.service')

function buildMatchQuery(requirements = {}) {
  const query = { availability: 'Available', page: '1', limit: '5' }
  if (requirements.budget?.min != null) query.budgetMin = String(requirements.budget.min)
  if (requirements.budget?.max != null) query.budgetMax = String(requirements.budget.max)
  if (requirements.locality) query.preferredLocation = requirements.locality
  else if (requirements.city) query.preferredLocation = requirements.city
  else if (requirements.preferredLocation) query.preferredLocation = requirements.preferredLocation
  if (requirements.bhk != null) query.bhk = String(requirements.bhk)
  if (requirements.propertyType && requirements.propertyType !== 'Other') query.propertyType = requirements.propertyType
  return query
}

async function findRecommendations(requirements, { matcher = properties.match } = {}) {
  return matcher(buildMatchQuery(requirements))
}

module.exports = { buildMatchQuery, findRecommendations }
