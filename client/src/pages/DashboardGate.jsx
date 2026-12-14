import { ArrowLeft, LockKeyhole } from 'lucide-react'
import { Link } from 'react-router-dom'
import '../styles/phase4.css'

export default function DashboardGate() {
  return <main className="phase-page gate-page">
    <header className="phase-topbar"><Link className="phase-back" to="/"><ArrowLeft size={16} /> ZameenAi</Link></header>
    <section className="dashboard-gate" aria-labelledby="gate-title">
      <span className="gate-icon"><LockKeyhole size={23} /></span>
      <span className="eyebrow"><span className="eyebrow-dot" /> Broker workspace</span>
      <h1 id="gate-title">Dashboard access is <em>not enabled yet.</em></h1>
      <p>Secure sign-in and role-based access are not implemented. For your protection, this page does not load leads, properties, conversations, visits, follow-ups, or dashboard statistics.</p>
      <Link className="button button-dark" to="/">Return to ZameenAi <ArrowLeft size={16} /></Link>
    </section>
  </main>
}
