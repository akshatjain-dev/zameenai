import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Building2, MapPin, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getApiErrorMessage, searchProperties } from '../services/api'
import { buildPropertySearchParams } from '../lib/property-search'
import '../styles/phase4.css'

const blankFilters = { city: '', locality: '', minPrice: '', maxPrice: '', bhk: '', propertyType: '', availability: 'Available' }
const types = ['Apartment', 'Villa', 'Plot', 'Independent House', 'Commercial', 'Other']
const availabilityOptions = ['Available', 'Under Offer', 'Sold', 'Rented', 'Unavailable']
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

function PropertyCard({ property }) {
  return <article className="property-card">
    <div className="property-card-top"><span><Building2 size={17} /> {property.propertyType}</span><span className="property-status">{property.availability}</span></div>
    <h2>{property.title}</h2>
    <p className="property-location"><MapPin size={15} /> {property.location?.locality}, {property.location?.city}</p>
    <div className="property-facts"><strong>{currency.format(property.price)}</strong><span>{property.bhk ? `${property.bhk} BHK` : 'Property listing'}</span></div>
    {property.description && <p className="property-description">{property.description}</p>}
    <span className="property-ref">Ref. {property.referenceCode}</span>
  </article>
}

export default function PropertySearchPage() {
  const [filters, setFilters] = useState(blankFilters)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState({ properties: [], pagination: { page: 1, pages: 0, total: 0 } })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (nextPage = page, activeFilters = filters) => {
    setLoading(true)
    setError('')
    try {
      const params = buildPropertySearchParams(activeFilters, nextPage, 9)
      const response = await searchProperties(params)
      setResult({ properties: response.data.data, pagination: response.data.meta.pagination })
      setPage(nextPage)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [filters, page])

  useEffect(() => {
    let active = true
    searchProperties(buildPropertySearchParams(blankFilters, 1, 9))
      .then((response) => {
        if (active) setResult({ properties: response.data.data, pagination: response.data.meta.pagination })
      })
      .catch((requestError) => { if (active) setError(getApiErrorMessage(requestError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const change = (event) => setFilters((current) => ({ ...current, [event.target.name]: event.target.value }))
  const submit = (event) => {
    event.preventDefault()
    if (filters.minPrice && filters.maxPrice && Number(filters.minPrice) > Number(filters.maxPrice)) {
      setError('Minimum budget cannot be greater than maximum budget.')
      return
    }
    load(1, filters)
  }

  return <main className="phase-page">
    <header className="phase-topbar"><Link className="phase-back" to="/"><ArrowLeft size={16} /> ZameenAi</Link><a href="/dashboard" className="phase-topbar-note">Broker access requires sign in</a></header>
    <section className="phase-container property-search">
      <span className="eyebrow"><span className="eyebrow-dot" /> Discover available homes</span>
      <h1>Find a place that <em>fits.</em></h1>
      <p className="phase-intro">Explore property listings by location, budget and the details that matter to you.</p>
      <form className="search-panel" onSubmit={submit}>
        <label className="phase-field"><span>City</span><input name="city" value={filters.city} onChange={change} placeholder="Jaipur" /></label>
        <label className="phase-field"><span>Area / locality</span><input name="locality" value={filters.locality} onChange={change} placeholder="Vaishali Nagar" /></label>
        <label className="phase-field"><span>Minimum budget (₹)</span><input name="minPrice" type="number" min="1" value={filters.minPrice} onChange={change} /></label>
        <label className="phase-field"><span>Maximum budget (₹)</span><input name="maxPrice" type="number" min="1" value={filters.maxPrice} onChange={change} /></label>
        <label className="phase-field"><span>BHK</span><select name="bhk" value={filters.bhk} onChange={change}><option value="">Any</option>{Array.from({ length: 10 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}</select></label>
        <label className="phase-field"><span>Property type</span><select name="propertyType" value={filters.propertyType} onChange={change}><option value="">Any type</option>{types.map((type) => <option key={type}>{type}</option>)}</select></label>
        <label className="phase-field"><span>Availability</span><select name="availability" value={filters.availability} onChange={change}>{availabilityOptions.map((value) => <option key={value}>{value}</option>)}</select></label>
        <button className="button button-dark search-submit" type="submit" disabled={loading}><Search size={16} /> {loading ? 'Searching…' : 'Search homes'}</button>
      </form>
      <div className="search-results-heading"><div><h2>Property listings</h2><p>{result.pagination.total} {result.pagination.total === 1 ? 'property' : 'properties'} found</p></div></div>
      {error && <div className="phase-alert error" role="alert">{error}<button type="button" onClick={() => load(1)}>Try again</button></div>}
      {loading ? <div className="phase-state" role="status">Loading properties…</div> : result.properties.length ? <div className="property-grid">{result.properties.map((property) => <PropertyCard key={property._id} property={property} />)}</div> : !error && <div className="phase-empty"><Building2 size={28} /><h3>No matching properties yet</h3><p>Try widening your budget or location filters, or check back as new homes are added.</p></div>}
      {result.pagination.pages > 1 && <nav className="phase-pagination" aria-label="Property result pages"><button type="button" disabled={page <= 1 || loading} onClick={() => load(page - 1)}><ArrowLeft size={16} /> Previous</button><span>Page {page} of {result.pagination.pages}</span><button type="button" disabled={page >= result.pagination.pages || loading} onClick={() => load(page + 1)}>Next <ArrowRight size={16} /></button></nav>}
    </section>
  </main>
}
