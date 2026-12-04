import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getJSON, queryString } from '../api'
import { formatDate } from './Records'
import Icon from './Icon'

function useHomeVisits(filters = {}) {
  const [visits, setVisits] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    getJSON(`home-visits/${queryString(filters)}`)
      .then((data) => { if (active) setVisits(Array.isArray(data) ? data : []) })
      .catch(() => { if (active) setVisits([]) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [filters.search, filters.area, filters.year, filters.theme])

  return { visits, loading }
}

function useAllHomeVisits() {
  const [visits, setVisits] = useState([])
  useEffect(() => {
    let active = true
    getJSON('home-visits/')
      .then((data) => { if (active) setVisits(Array.isArray(data) ? data : []) })
      .catch(() => {})
    return () => { active = false }
  }, [])
  return visits
}

function visitPath(slug) {
  return `/homes-we-visit/${slug}`
}

function themeLabel(value) {
  const labels = {
    food: 'Food',
    supplies: 'Supplies',
    music: 'Music',
    play: 'Play',
    learning: 'Learning',
    mentoring: 'Mentoring',
  }
  return labels[value] || value
}

function VisitMeta({ visit }) {
  const parts = [visit.area, formatDate(visit.visited_on)].filter(Boolean)
  return <span className="visit-card__meta">{parts.join(' / ')}</span>
}

function FeaturedVisit({ visit }) {
  return (
    <article className="visit-featured">
      {visit.image_url ? (
        <div className="visit-featured__media">
          <img
            src={visit.image_url}
            alt={visit.image_alt || `Visit to ${visit.home_name}`}
            loading="lazy"
          />
        </div>
      ) : (
        <div className="visit-featured__media visit-featured__media--placeholder" aria-hidden="true">
          <span>{visit.home_name}</span>
        </div>
      )}
      <div className="visit-featured__body">
        <p className="kicker">Featured visit</p>
        <h3><Link to={visitPath(visit.slug)}>{visit.home_name}</Link></h3>
        <VisitMeta visit={visit} />
        {visit.quote && (
          <blockquote className="visit-featured__quote">
            <p>{visit.quote}</p>
            {visit.quote_attribution && <footer>{visit.quote_attribution}</footer>}
          </blockquote>
        )}
        {visit.summary && <p>{visit.summary}</p>}
        {visit.support_theme && (
          <p className="visit-card__focus">Focus: {themeLabel(visit.support_theme)}</p>
        )}
        <div className="visit-featured__actions">
          <Link className="btn btn--primary" to={visitPath(visit.slug)}>
            Read the visit story <Icon name="arrowRight" />
          </Link>
          {visit.field_notes?.[0] && (
            <Link className="text-link" to={`/field-notes/${visit.field_notes[0].slug}`}>
              Read the Field Note <Icon name="arrowRight" />
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}

function VisitCard({ visit }) {
  return (
    <article className="visit-card">
      {visit.image_url && (
        <div className="visit-card__media">
          <img
            src={visit.image_url}
            alt={visit.image_alt || `Visit to ${visit.home_name}`}
            loading="lazy"
          />
        </div>
      )}
      <div className="visit-card__body">
        <VisitMeta visit={visit} />
        <h3><Link to={visitPath(visit.slug)}>{visit.home_name}</Link></h3>
        {visit.summary && <p>{visit.summary}</p>}
        {visit.support_theme && (
          <p className="visit-card__focus">Focus: {themeLabel(visit.support_theme)}</p>
        )}
        <Link className="text-link" to={visitPath(visit.slug)}>
          Read the visit <Icon name="arrowRight" />
        </Link>
      </div>
    </article>
  )
}

export function ImpactHomesSummary() {
  const allVisits = useAllHomeVisits()
  if (allVisits.length === 0) return null

  const areas = [...new Set(allVisits.map((visit) => visit.area).filter(Boolean))]
  const homes = new Set(allVisits.map((visit) => visit.home_name)).size
  const withNotes = allVisits.filter((visit) => (visit.field_notes || []).length > 0).length

  return (
    <section className="content-section content-section--tint" aria-labelledby="impact-homes-title">
      <div className="container">
        <div className="impact-visits">
          <div>
            <p className="kicker"><Icon name="home" /> Where we have shown up</p>
            <h2 id="impact-homes-title" className="display">Homes we have visited.</h2>
            <p className="lede">
              Visit records show {homes} {homes === 1 ? 'home' : 'homes'} across{' '}
              {areas.length} {areas.length === 1 ? 'area' : 'areas'} in and around Nairobi.
              Only visits that have been cleared for publication appear here.
            </p>
            <Link className="text-link" to="/how-we-help#homes-we-have-visited">
              See the homes we have visited <Icon name="arrowRight" />
            </Link>
          </div>
          <dl className="impact-visits__stats">
            <div>
              <dt>Homes</dt>
              <dd>{homes}</dd>
            </div>
            <div>
              <dt>Areas</dt>
              <dd>{areas.length}</dd>
            </div>
            <div>
              <dt>Linked Field Notes</dt>
              <dd>{withNotes}</dd>
            </div>
          </dl>
        </div>
        {areas.length > 0 && <p className="impact-visits__areas">{areas.join(', ')}</p>}
      </div>
    </section>
  )
}

export default function HomeVisitsShowcase() {
  const [filters, setFilters] = useState({ area: '', year: '', theme: '' })
  const allVisits = useAllHomeVisits()
  const { visits, loading } = useHomeVisits(filters)

  const areas = useMemo(
    () => [...new Set(allVisits.map((visit) => visit.area).filter(Boolean))].sort(),
    [allVisits],
  )
  const years = useMemo(
    () => [...new Set(allVisits.map((visit) => String(visit.visited_on || '').slice(0, 4)).filter((y) => y && y !== 'null'))].sort().reverse(),
    [allVisits],
  )
  const themes = useMemo(
    () => [...new Set(allVisits.map((visit) => visit.support_theme).filter(Boolean))].sort(),
    [allVisits],
  )

  if (!loading && allVisits.length === 0) return null

  const featured = visits.find((visit) => visit.is_featured) || visits[0]
  const rest = featured ? visits.filter((visit) => visit.id !== featured.id) : visits

  return (
    <section
      id="homes-we-have-visited"
      className="content-section visit-showcase"
      aria-labelledby="homes-visited-title"
    >
      <div className="container">
        <div className="visit-showcase__head">
          <div>
            <p className="kicker"><Icon name="home" /> Homes we have visited</p>
            <h2 id="homes-visited-title" className="display">Behind every visit is a reason to smile.</h2>
          </div>
          <p className="lede">
            We visit children's homes across Nairobi and neighbouring towns. Each home is
            listed by area, never by address, and stories are shared only after the home has
            agreed and the content has been reviewed.
          </p>
        </div>

        {areas.length > 0 && (
          <div className="visit-trail" aria-label="Areas visited">
            <span className="visit-trail__label">Areas visited</span>
            <ul>
              {areas.map((area) => <li key={area}>{area}</li>)}
            </ul>
          </div>
        )}

        {(areas.length > 0 || years.length > 0 || themes.length > 0) && (
          <div className="visit-filters" aria-label="Filter visits">
            <label>
              <span>Area</span>
              <select value={filters.area} onChange={(e) => setFilters((c) => ({ ...c, area: e.target.value }))}>
                <option value="">All areas</option>
                {areas.map((area) => <option key={area} value={area}>{area}</option>)}
              </select>
            </label>
            <label>
              <span>Year</span>
              <select value={filters.year} onChange={(e) => setFilters((c) => ({ ...c, year: e.target.value }))}>
                <option value="">All years</option>
                {years.map((year) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label>
              <span>Focus</span>
              <select value={filters.theme} onChange={(e) => setFilters((c) => ({ ...c, theme: e.target.value }))}>
                <option value="">All focuses</option>
                {themes.map((theme) => <option key={theme} value={theme}>{themeLabel(theme)}</option>)}
              </select>
            </label>
          </div>
        )}

        {loading ? (
          <p className="visit-showcase__note">Loading visits…</p>
        ) : visits.length === 0 ? (
          <p className="visit-showcase__note">No visits match these filters.</p>
        ) : (
          <>
            {featured && <FeaturedVisit visit={featured} />}
            {rest.length > 0 && (
              <div className="visit-grid">
                {rest.map((visit) => <VisitCard key={visit.id} visit={visit} />)}
              </div>
            )}
          </>
        )}

        {visits.some((visit) => visit.image_url) && (
          <section className="visit-gallery" aria-labelledby="visit-gallery-title">
            <div className="visit-gallery__head">
              <p className="kicker">A day with us</p>
              <h3 id="visit-gallery-title">Moments from visits</h3>
              <p>Photos appear here only after consent and safeguarding review.</p>
            </div>
            <div className="visit-gallery__grid">
              {visits.filter((visit) => visit.image_url).map((visit) => (
                <figure key={`gallery-${visit.id}`} className="visit-gallery__item">
                  <img
                    src={visit.image_url}
                    alt={visit.image_alt || `Visit to ${visit.home_name}`}
                    loading="lazy"
                  />
                  <figcaption>{visit.home_name}{visit.area ? `, ${visit.area}` : ''}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <div className="visit-support-cta">
          <div>
            <p className="kicker">Support the next visit</p>
            <h3>Help us plan the next visit.</h3>
            <p>
              We welcome support through supplies, volunteering, or partnerships.
              If you would like to help, get in touch and we can share what is needed.
            </p>
          </div>
          <div className="visit-support-cta__actions">
            <Link className="btn btn--primary" to="/get-involved">Volunteer</Link>
            <Link className="btn btn--secondary" to="/support-us">Support a visit</Link>
            <Link className="text-link" to="/contact">Contact us <Icon name="arrowRight" /></Link>
          </div>
        </div>

        <div className="visit-showcase__note">
          <p>
            These moments come from our archive and are shared with permission. Photos or
            names of children are published only after consent and safeguarding review.
          </p>
          <p>
            Read more visit stories in <Link to="/field-notes?visit=Homes%20visited">Field Notes</Link>.
          </p>
        </div>
      </div>
    </section>
  )
}
