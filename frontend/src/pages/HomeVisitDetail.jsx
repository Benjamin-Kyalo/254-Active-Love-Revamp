import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getJSON } from '../api'
import { LoadingState } from '../components/AsyncState'
import Icon from '../components/Icon'
import { formatDate } from '../components/Records'
import { useDocumentMeta } from '../meta'

export default function HomeVisitDetail() {
  const { slug } = useParams()
  const [visit, setVisit] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    getJSON(`home-visits/${slug}/`)
      .then((data) => { if (active) setVisit(data) })
      .catch((requestError) => { if (active) setError(requestError) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug])

  const structuredData = visit ? {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `A visit to ${visit.home_name}`,
    description: visit.summary,
    datePublished: visit.visited_on || undefined,
    about: {
      '@type': 'Place',
      name: visit.area,
    },
    publisher: {
      '@type': 'Organization',
      name: '254 Active Love',
    },
  } : null

  useDocumentMeta(
    visit ? `${visit.home_name} visit | 254 Active Love` : 'Home visit | 254 Active Love',
    visit?.summary,
    structuredData,
  )

  if (loading) return <LoadingState label="Loading visit…" />

  const notFound = error?.status === 404 || (!error && !visit)
  if (notFound || error) {
    return (
      <article className="page-shell">
        <header className="page-hero page-hero--article">
          <div className="container container--narrow">
            <p className="kicker"><Icon name="home" /> Home visits</p>
            <h1 className="display">{notFound ? 'Visit not found' : 'Visit unavailable'}</h1>
            <p className="lede">
              {notFound
                ? 'This visit is not available. It may still be with the home or in safeguarding review.'
                : error.message}
            </p>
          </div>
        </header>
        <section className="content-section">
          <div className="container container--narrow">
            <p className="back-link">
              <Link to="/how-we-help#homes-we-have-visited">
                <Icon name="arrowLeft" /> Back to the homes we have visited
              </Link>
            </p>
          </div>
        </section>
      </article>
    )
  }

  return (
    <article className="page-shell">
      <header className="page-hero page-hero--article">
        <div className="container container--narrow">
          <p className="kicker"><Icon name="home" /> Home visit / {visit.area}</p>
          <h1 className="display">{visit.home_name}</h1>
          {visit.summary && <p className="lede">{visit.summary}</p>}
          <p className="record-card__meta">
            {[visit.area, formatDate(visit.visited_on)].filter(Boolean).join(' / ')}
          </p>
        </div>
      </header>
      <section className="content-section">
        <div className="container container--narrow">
          {visit.image_url && (
            <figure className="visit-detail__media">
              <img
                src={visit.image_url}
                alt={visit.image_alt || `Visit to ${visit.home_name}`}
                loading="eager"
              />
            </figure>
          )}

          {visit.quote && (
            <blockquote className="visit-featured__quote">
              <p>{visit.quote}</p>
              {visit.quote_attribution && <footer>{visit.quote_attribution}</footer>}
            </blockquote>
          )}

          {visit.support_focus && (
            <div className="visit-detail__focus">
              <h2>What the visit involved</h2>
              <p>{visit.support_focus}</p>
              {visit.support_theme && (
                <p className="visit-card__focus">
                  Focus: {{ food: 'Food', supplies: 'Supplies', music: 'Music', play: 'Play', learning: 'Learning', mentoring: 'Mentoring' }[visit.support_theme] || visit.support_theme}
                </p>
              )}
            </div>
          )}

          {visit.story
            ? <div className="prose" dangerouslySetInnerHTML={{ __html: visit.story }} />
            : <p className="lede">{visit.summary}</p>}

          {visit.field_notes?.length > 0 && (
            <section className="related-block">
              <h2><Icon name="notes" /> Field Notes from this home</h2>
              <ul className="related-list">
                {visit.field_notes.map((note) => (
                  <li key={note.id}>
                    <Link to={`/field-notes/${note.slug}`}>{note.title}</Link>
                    {note.published_at && <small> ({formatDate(note.published_at)})</small>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="back-link">
            <Link to="/how-we-help#homes-we-have-visited">
              <Icon name="arrowLeft" /> Back to the homes we have visited
            </Link>
          </p>
        </div>
      </section>
    </article>
  )
}
