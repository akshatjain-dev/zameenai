export function validateInquiry(values) {
  const errors = {}
  if (!values.name.trim()) errors.name = 'Please enter your name.'
  if (!/^\+?[\d\s().-]{7,20}$/.test(values.phone.trim()) || values.phone.replace(/\D/g, '').length < 7) {
    errors.phone = 'Enter a valid phone number.'
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.'
  if (!values.budget || Number(values.budget) <= 0) errors.budget = 'Enter a budget greater than zero.'
  if (!values.preferredLocation.trim()) errors.preferredLocation = 'Enter your preferred location.'
  if (!values.propertyType) errors.propertyType = 'Choose a property type.'
  if (values.bhk && (!Number.isInteger(Number(values.bhk)) || Number(values.bhk) < 1 || Number(values.bhk) > 20)) {
    errors.bhk = 'Choose a valid BHK count.'
  }
  if (!['Buy', 'Rent'].includes(values.purpose)) errors.purpose = 'Choose buy or rent.'
  return errors
}

export function toLeadPayload(values) {
  return {
    name: values.name.trim(),
    phone: values.phone.trim(),
    email: values.email.trim(),
    budget: { max: Number(values.budget) },
    preferredLocation: values.preferredLocation.trim(),
    propertyType: values.propertyType,
    ...(values.bhk ? { bhk: Number(values.bhk) } : {}),
    purpose: values.purpose,
    source: 'Website',
  }
}
