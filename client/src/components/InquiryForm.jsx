import { useRef, useState } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { createLead, getApiErrorMessage } from '../services/api'
import { toLeadPayload, validateInquiry } from '../lib/inquiry'
import TurnstileWidget from './TurnstileWidget'

const initialValues = { name: '', phone: '', email: '', budget: '', preferredLocation: '', propertyType: '', bhk: '', purpose: '' }

function Field({ label, error, children }) {
  return <label className="phase-field">
    <span>{label}</span>
    {children}
    {error && <small className="phase-field-error">{error}</small>}
  </label>
}

export default function InquiryForm() {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState({ kind: '', message: '' })
  const [submitting, setSubmitting] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaError, setCaptchaError] = useState('')
  const [captchaResetCount, setCaptchaResetCount] = useState(0)
  const idempotencyKeyRef = useRef(null)
  const turnstileSiteKey = import.meta.env?.VITE_TURNSTILE_SITE_KEY

  const change = (event) => {
    idempotencyKeyRef.current = null
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }))
    setErrors((current) => ({ ...current, [event.target.name]: '' }))
    setStatus({ kind: '', message: '' })
  }

  async function submit(event) {
    event.preventDefault()
    const nextErrors = validateInquiry(values)
    setErrors(nextErrors)
    setStatus({ kind: '', message: '' })
    if (Object.keys(nextErrors).length) return
    if (!captchaToken) {
      setStatus({ kind: 'error', message: 'Please complete human verification.' })
      return
    }

    setSubmitting(true)
    try {
      idempotencyKeyRef.current ||= crypto.randomUUID()
      await createLead(toLeadPayload(values), undefined, {
        captchaToken,
        idempotencyKey: idempotencyKeyRef.current,
      })
      idempotencyKeyRef.current = null
      setValues(initialValues)
      setStatus({ kind: 'success', message: 'Thank you. Your enquiry has been received.' })
    } catch (error) {
      setStatus({ kind: 'error', message: getApiErrorMessage(error) })
    } finally {
      setCaptchaToken('')
      setCaptchaResetCount((count) => count + 1)
      setSubmitting(false)
    }
  }

  return <div className="inquiry-wrap">
    <div className="inquiry-heading"><span className="eyebrow eyebrow-light"><span className="eyebrow-dot" /> Tell us what feels like home</span><h3>Start with a few <em>details.</em></h3><p>Our team can use your preferences to understand what you are looking for.</p></div>
    <form className="inquiry-form" onSubmit={submit} noValidate>
      <Field label="Your name" name="name" error={errors.name}><input name="name" autoComplete="name" maxLength="100" value={values.name} onChange={change} /></Field>
      <Field label="Phone" name="phone" error={errors.phone}><input name="phone" type="tel" autoComplete="tel" maxLength="20" value={values.phone} onChange={change} /></Field>
      <Field label="Email" name="email" error={errors.email}><input name="email" type="email" autoComplete="email" maxLength="254" value={values.email} onChange={change} /></Field>
      <Field label="Maximum budget (₹)" name="budget" error={errors.budget}><input name="budget" type="number" min="1" step="1" inputMode="numeric" value={values.budget} onChange={change} /></Field>
      <Field label="Preferred city or area" name="preferredLocation" error={errors.preferredLocation}><input name="preferredLocation" maxLength="160" value={values.preferredLocation} onChange={change} /></Field>
      <Field label="Property type" name="propertyType" error={errors.propertyType}><select name="propertyType" value={values.propertyType} onChange={change}><option value="">Select a type</option>{['Apartment', 'Villa', 'Plot', 'Independent House', 'Other'].map((type) => <option key={type}>{type}</option>)}</select></Field>
      <Field label="BHK (optional)" name="bhk" error={errors.bhk}><select name="bhk" value={values.bhk} onChange={change}><option value="">Any</option>{Array.from({ length: 10 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} BHK</option>)}</select></Field>
      <Field label="Looking to" name="purpose" error={errors.purpose}><select name="purpose" value={values.purpose} onChange={change}><option value="">Choose one</option><option>Buy</option><option>Rent</option></select></Field>
      <div className="inquiry-verification">
        {turnstileSiteKey
          ? <TurnstileWidget
              siteKey={turnstileSiteKey}
              onToken={(token) => {
                setCaptchaToken(token)
                setCaptchaError('')
              }}
              onError={setCaptchaError}
              resetCount={captchaResetCount}
            />
          : <p role="alert">Secure enquiry verification is not configured.</p>}
        {captchaError && <p role="alert">{captchaError}</p>}
      </div>
      <div className="inquiry-submit">
        {status.message && <p className={`phase-alert ${status.kind}`} role={status.kind === 'error' ? 'alert' : 'status'}>{status.kind === 'success' && <CheckCircle2 size={17} />}{status.message}</p>}
        <button className="button button-cream" type="submit" disabled={submitting || !turnstileSiteKey || !captchaToken}>{submitting ? 'Sending…' : 'Send enquiry'} {!submitting && <ArrowRight size={16} />}</button>
      </div>
    </form>
  </div>
}
