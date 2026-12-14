import { useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import {
  ArrowDown, ArrowRight, Building2, Check, Compass,
  Handshake, Home, Menu, MessageCircle, Search, Sparkles, CalendarDays, X,
} from 'lucide-react'
import './App.css'
import './styles/phase4.css'
import InquiryForm from './components/InquiryForm'
import PropertySearchPage from './pages/PropertySearchPage'
import DashboardGate from './pages/DashboardGate'

const features = [
  { icon: Search, title: 'AI property discovery', copy: 'Share what matters to you and explore property options that fit your search.' },
  { icon: Sparkles, title: 'Smart recommendations', copy: 'Bring budget, location, BHK and personal preferences into one thoughtful shortlist.' },
  { icon: MessageCircle, title: 'WhatsApp assistance', copy: 'A planned conversational experience for exploring real estate, wherever you are.' },
  { icon: CalendarDays, title: 'Site visit scheduling', copy: 'Make it easier to move from an interesting property to a visit with a broker.' },
  { icon: Building2, title: 'Lead management', copy: 'Help real estate professionals keep customer enquiries clear and organized.' },
  { icon: Handshake, title: 'Human assistance', copy: 'Connect with a real broker when you would like personal guidance.' },
]

const steps = [
  { number: '01', icon: MessageCircle, title: 'Start a conversation', copy: 'Tell us what you are looking for: a place to live, a budget, a location, and what feels like home.' },
  { number: '02', icon: Compass, title: 'Discover properties', copy: 'AI assistance helps you explore options that reflect your requirements and preferences.' },
  { number: '03', icon: CalendarDays, title: 'Plan a visit', copy: 'When something feels right, request a visit and connect with a real estate professional.' },
]

function Brand({ light = false }) {
  return <a className={`brand${light ? ' brand-light' : ''}`} href="#home" aria-label="ZameenAi home">
    <span className="brand-mark"><Home size={19} strokeWidth={2.2} /></span>
    <span>Zameen<span className="brand-ai">Ai</span></span>
  </a>
}

function Navbar() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const links = [['Features', '#features'], ['Properties', '/properties'], ['How it works', '#how-it-works'], ['About', '#about'], ['Contact', '#contact']]
  return <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
    <nav className="nav-wrap container" aria-label="Main navigation">
      <Brand />
      <div className={`nav-links${open ? ' nav-open' : ''}`}>
        {links.map(([name, href]) => href.startsWith('/')
          ? <Link key={name} to={href} onClick={() => setOpen(false)}>{name}</Link>
          : <a key={name} href={href} onClick={() => setOpen(false)}>{name}</a>)}
        <a className="button button-dark nav-mobile-cta" href="#contact" onClick={() => setOpen(false)}>Explore ZameenAi <ArrowRight size={16} /></a>
      </div>
      <a className="button button-dark nav-cta" href="#contact">Explore ZameenAi <ArrowRight size={16} /></a>
      <button className="menu-toggle" type="button" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </nav>
  </header>
}

function Hero() {
  return <section className="hero" id="home">
    <div className="hero-photo" role="img" aria-label="Sunlit contemporary home surrounded by greenery" />
    <div className="hero-shade" />
    <div className="container hero-content">
      <div className="hero-copy">
        <span className="eyebrow eyebrow-light"><span className="eyebrow-dot" /> A more thoughtful way to find home</span>
        <h1>Your next home starts with a <em>smarter conversation.</em></h1>
        <p>Discover properties, explore personalized recommendations, and connect with real estate professionals through an intelligent AI-powered experience.</p>
        <div className="hero-actions">
          <a className="button button-cream" href="#features">Explore ZameenAi <ArrowRight size={17} /></a>
          <a className="button button-ghost" href="#how-it-works">How it works <ArrowDown size={16} /></a>
        </div>
      </div>
      <div className="hero-note"><Sparkles size={15} /><span>Thoughtful discovery,<br />made around you.</span></div>
      <div className="hero-bottom">
        {['AI-powered assistance', 'Smart property discovery', 'Simplified site visits'].map((x) => <span key={x}><Check size={14} /> {x}</span>)}
      </div>
    </div>
    <span className="hero-index">01 — 03</span>
  </section>
}

function Intro() {
  return <section className="intro section-pad">
    <div className="container intro-grid">
      <span className="eyebrow"><span className="eyebrow-dot" /> A better way to begin</span>
      <div><h2>Finding a home should feel <em>more human.</em></h2>
        <p className="intro-copy">The right place begins with the right questions. ZameenAi is being built to make property discovery feel more personal, clear, and connected—from the first conversation to the first visit.</p>
        <a className="text-link" href="#about">Get to know ZameenAi <ArrowRight size={16} /></a>
      </div>
      <div className="intro-aside"><span className="aside-line" /><p>Better questions.<br />More relevant possibilities.<br />A clearer next step.</p></div>
    </div>
  </section>
}

function Features() {
  return <section className="features section-pad" id="features">
    <div className="container">
      <div className="section-heading"><div><span className="eyebrow"><span className="eyebrow-dot" /> Designed around your journey</span><h2>Good decisions start<br />with <em>good guidance.</em></h2></div><p>ZameenAi brings helpful discovery, clear recommendations, and human support into one considered experience.</p></div>
      <div className="feature-grid">{features.map(({ icon: Icon, title, copy }, i) => <article className="feature-card" key={title}>
        <div className="feature-top"><span className="feature-icon"><Icon size={20} strokeWidth={1.7} /></span><span className="card-number">0{i + 1}</span></div>
        <h3>{title}</h3><p>{copy}</p><ArrowRight className="feature-arrow" size={18} />
      </article>)}</div>
      <p className="planned-note"><span /> ZameenAi is in development. Features shown describe our product vision.</p>
    </div>
  </section>
}

function HowItWorks() {
  return <section className="journey section-pad" id="how-it-works">
    <div className="container">
      <div className="section-heading journey-heading"><div><span className="eyebrow eyebrow-light"><span className="eyebrow-dot" /> A simple three-step journey</span><h2>From first thought<br />to <em>front door.</em></h2></div><p>When you're ready to explore, a more connected experience can make every next step feel simpler.</p></div>
      <div className="steps">{steps.map(({ number, icon: Icon, title, copy }, i) => <article className="step" key={number}>
        <div className="step-marker"><span>{number}</span><i><Icon size={20} strokeWidth={1.6} /></i></div>
        {i < steps.length - 1 && <span className="step-connector" />}
        <h3>{title}</h3><p>{copy}</p>
      </article>)}</div>
      <div className="journey-foot"><span>Built to make the journey feel clearer.</span><a href="#contact">Stay in the loop <ArrowRight size={16} /></a></div>
    </div>
  </section>
}

function WhatsAppDemo() {
  return <section className="whatsapp section-pad">
    <div className="container whatsapp-grid">
      <div className="whatsapp-copy"><span className="eyebrow"><span className="eyebrow-dot" /> A conversation that feels natural</span>
        <h2>Property search,<br />in your <em>own words.</em></h2>
        <p>Imagine sharing your preferences in a familiar chat and getting help exploring what might fit. That’s the WhatsApp experience we’re working toward.</p>
        <div className="illustrative-label"><span className="illustrative-dot" /> Illustrative conversation · Not a live integration</div>
      </div>
      <div className="chat-card" aria-label="Illustrative WhatsApp-style conversation, not a live integration">
        <div className="chat-header"><div className="chat-avatar"><Home size={17} /></div><div><strong>ZameenAi</strong><span>Property discovery assistant</span></div><span className="chat-menu"><span /><span /><span /></span></div>
        <div className="chat-body">
          <div className="chat-date">TODAY</div>
          <div className="bubble bubble-user">I am looking for a 2BHK flat in Jaipur under 40 lakh.<time>10:42 AM</time></div>
          <div className="bubble bubble-ai">Sure! Which area in Jaipur would you prefer?<time>10:42 AM <Check size={12} /></time></div>
          <div className="bubble bubble-user">Vaishali Nagar.<time>10:43 AM</time></div>
          <div className="bubble bubble-ai">I can help you explore properties matching your preferences.<time>10:43 AM <Check size={12} /></time></div>
        </div>
        <div className="chat-input"><span>Message</span><span className="chat-send"><ArrowRight size={16} /></span></div>
        <span className="chat-caption">A product vision by ZameenAi</span>
      </div>
    </div>
  </section>
}

function About() {
  return <section className="about section-pad" id="about">
    <div className="container about-grid">
      <div className="about-visual"><img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=82" alt="Warm, light-filled modern home interior" loading="lazy" /><span className="image-caption">A little closer to the place you imagine.</span><div className="image-stamp"><Home size={21} /><span>Finding<br />your place</span></div></div>
      <div className="about-copy"><span className="eyebrow"><span className="eyebrow-dot" /> A little about us</span><h2>A new way to find <em>your place.</em></h2><p>ZameenAi is being built to make property discovery and real estate interactions simpler. Our vision is to bring intelligent assistance, property recommendations, and customer communication together in one convenient experience.</p><p>We believe finding a place is personal. The tools that help you find one should feel that way, too.</p><a href="#contact" className="text-link">Talk to our team <ArrowRight size={16} /></a></div>
    </div>
  </section>
}

function Contact() {
  return <section className="contact section-pad" id="contact">
    <div className="container contact-inner"><div className="contact-top"><span className="eyebrow eyebrow-light"><span className="eyebrow-dot" /> The conversation starts here</span><span className="contact-mark"><Home size={22} /></span></div>
      <div className="contact-main"><div><h2>Let’s find a better<br />way to <em>find home.</em></h2><p>Curious about ZameenAi or interested in following our journey? We’d be glad to hear from you.</p></div><a className="button button-cream" href="#contact-details">View contact details <ArrowRight size={17} /></a></div>
      <InquiryForm />
      <div className="contact-details" id="contact-details"><div><span>Business</span><strong>ZameenAi</strong></div><div><span>Email</span><strong className="placeholder">Business email pending</strong></div><div><span>WhatsApp</span><strong className="placeholder">Contact details pending</strong></div><div><span>Website</span><strong>ZameenAi · Official website</strong></div></div>
    </div>
  </section>
}

function Footer() {
  return <footer className="footer"><div className="container footer-main"><div className="footer-about"><Brand light /><p>An AI-powered real estate assistant being built to make discovering your next place feel simpler.</p></div><div className="footer-links"><span>Explore</span><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#about">About</a><a href="#contact">Contact</a></div><div className="footer-links"><span>Get in touch</span><a href="#contact">ZameenAi</a><a href="#contact-details">Business email pending</a><a href="#contact-details">WhatsApp contact pending</a></div></div><div className="container footer-bottom"><span>© 2026 ZameenAi. All rights reserved.</span><span className="legal-pending">Privacy policy · Pending <i /> Terms · Pending</span><a href="#home">Back to top ↑</a></div></footer>
}

function LandingPage() {
  return <><Navbar /><main><Hero /><Intro /><Features /><HowItWorks /><WhatsAppDemo /><About /><Contact /></main><Footer /></>
}

function App() {
  return <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/properties" element={<PropertySearchPage />} />
    <Route path="/dashboard" element={<DashboardGate />} />
    <Route path="*" element={<LandingPage />} />
  </Routes>
}

export default App
