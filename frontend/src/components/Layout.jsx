import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import Icon from './Icon'
import { NewsletterForm } from './Forms'
import InteractionEffects from './InteractionEffects'
import { getBranding, getSiteSetting } from '../siteBranding'

const primaryNav = [
  { label: 'Our story', to: '/our-story' },
  { label: 'Our work', to: '/how-we-help' },
  { label: 'Get involved', to: '/get-involved' },
  { label: 'Field Notes', to: '/field-notes' },
  { label: 'Community', to: '/community-hub' },
  { label: 'Our impact', to: '/our-impact' },
]

export default function Layout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [brand] = useState(() => getBranding().brand)
  const organisationName = getSiteSetting('organisation_name')
  const slogan = getSiteSetting('slogan')
  const tagline = getSiteSetting('tagline')
  const location = useLocation()
  const navRef = useRef(null)
  const toggleRef = useRef(null)

  const footerLogo = brand?.logo_url?.replace(/\.png(\?.*)?$/, '-footer.png$1') || brand?.logo_url
  const supportActive = location.pathname === '/support-us'

  useEffect(() => {
    setMenuOpen(false)
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      return undefined
    }
    const id = decodeURIComponent(location.hash.slice(1))
    const reveal = () => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' })
    }
    // Content loads progressively, so keep the anchor settled for a moment
    // instead of jumping once and drifting as sections grow above it.
    let attempts = 0
    reveal()
    const timer = window.setInterval(() => {
      attempts += 1
      reveal()
      if (attempts >= 8) window.clearInterval(timer)
    }, 180)
    return () => window.clearInterval(timer)
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (!menuOpen) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        toggleRef.current?.focus()
      }
    }
    const closeOnOutsideClick = (event) => {
      if (!navRef.current?.contains(event.target) && !toggleRef.current?.contains(event.target)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsideClick)
    }
  }, [menuOpen])

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container site-header__inner">
          <Link to="/" className={`brand ${brand?.logo_url ? 'brand--logo' : ''}`} aria-label={`${organisationName} home`}>
            {brand?.logo_url ? (
              <img className="brand__logo" src={brand.logo_url} alt={brand.alt_text || organisationName} />
            ) : (
              <span className="brand__mark" aria-hidden="true">254</span>
            )}
            {(!brand?.logo_url || brand?.show_wordmark) && (
              <span className="brand__text"><strong>ACTIVE LOVE</strong><small>LOVE IN ACTION</small></span>
            )}
          </Link>
          <button
            ref={toggleRef}
            className="nav-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} />
            <span className="sr-only">Toggle navigation</span>
          </button>
          <nav ref={navRef} id="primary-navigation" className={`primary-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Primary navigation">
            <ul>
              <li><NavLink to="/" end className={({ isActive }) => (isActive ? 'nav-link is-active' : 'nav-link')}>Home</NavLink></li>
              {primaryNav.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) => (isActive ? 'nav-link is-active' : 'nav-link')}
                  >
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
            <Link
              to="/support-us"
              className={`support-button${supportActive ? ' is-active' : ''}`}
              aria-current={supportActive ? 'page' : undefined}
            >
              <Icon name="heart" />
              <span>Support our work</span>
            </Link>
          </nav>
        </div>
      </header>

      <main id="main">{children}</main>

      <footer className="site-footer">
        <div className="container footer-grid">
          <div className="footer-intro">
            {brand?.logo_url && (
              <img
                className="footer-logo"
                src={footerLogo}
                alt={brand.alt_text || organisationName}
                onError={(event) => { event.currentTarget.src = brand.logo_url }}
              />
            )}
            <p className="kicker kicker--light">{slogan}</p>
            <h2>{tagline}</h2>
            <Link className="footer-leadership" to="/our-story#team">
              <span className="footer-leadership__label">Leadership</span>
              <span className="footer-leadership__title">The hands and hearts behind the work</span>
              <span className="footer-leadership__arrow" aria-hidden="true"><Icon name="arrowRight" /></span>
            </Link>
          </div>
          <div>
            <h3>Explore</h3>
            <ul className="footer-links">
              <li><Link to="/our-impact">Our Impact</Link></li>
              <li><Link to="/field-notes">Field Notes</Link></li>
              <li><Link to="/get-involved">Get Involved</Link></li>
              <li><Link to="/community-hub">Community Hub</Link></li>
              <li><Link to="/transparency">Transparency Centre</Link></li>
              <li><Link to="/support-us">Support Us</Link></li>
            </ul>
          </div>
          <div>
            <h3>Accountability</h3>
            <ul className="footer-links">
              <li><Link to="/privacy">Privacy &amp; Safeguarding</Link></li>
              <li><Link to="/contact">Contact</Link></li>
              <li><a href="/sitemap.xml">Sitemap</a></li>
            </ul>
          </div>
          <div className="footer-updates">
            <h3>Stay connected</h3>
            <p>Occasional updates about activities, opportunities and the work being done.</p>
            <NewsletterForm />
          </div>
        </div>
        <div className="container footer-bottom">
          <p>© {new Date().getFullYear()} {organisationName}.</p>
        </div>
      </footer>

      <InteractionEffects />
    </>
  )
}
