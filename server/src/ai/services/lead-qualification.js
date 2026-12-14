function evaluateLead(requirements = {}) {
  let score = 0
  if (requirements.budget?.min != null && requirements.budget?.max != null) score += 25
  else if (requirements.budget?.max != null || requirements.budget?.min != null) score += 18
  if (requirements.city || requirements.locality || requirements.preferredLocation) score += 25
  if (requirements.bhk || requirements.propertyType) score += 20
  if (requirements.timeline && requirements.timeline !== 'Undecided') score += 15
  if (requirements.purpose === 'Buy' || requirements.purpose === 'Rent') score += 15

  const complete = Boolean(
    requirements.phone
    && (requirements.budget?.max != null || requirements.budget?.min != null)
    && (requirements.city || requirements.locality || requirements.preferredLocation)
    && (requirements.bhk || requirements.propertyType),
  )
  return {
    score: Math.min(score, 100),
    phone: Boolean(requirements.phone),
    qualificationStatus: complete && score >= 70 && (requirements.purpose === 'Buy' || requirements.purpose === 'Rent') ? 'Qualified' : 'Pending',
    leadStatus: complete && score >= 70 && (requirements.purpose === 'Buy' || requirements.purpose === 'Rent') ? 'Qualified' : 'New',
    budgetConfirmed: Boolean(requirements.budget?.max != null),
    timeline: requirements.timeline || 'Undecided',
    interest: requirements.purpose === 'Buy' || requirements.purpose === 'Rent',
    complete,
    missingFields: [
      ...(!requirements.phone ? ['phone'] : []),
      ...(!requirements.budget?.max && !requirements.budget?.min ? ['budget'] : []),
      ...(!requirements.city && !requirements.locality && !requirements.preferredLocation ? ['location'] : []),
      ...(!requirements.bhk && !requirements.propertyType ? ['propertyRequirement'] : []),
      ...(!requirements.purpose ? ['purpose'] : []),
      ...(!requirements.timeline || requirements.timeline === 'Undecided' ? ['timeline'] : []),
    ],
  }
}

module.exports = { evaluateLead }
