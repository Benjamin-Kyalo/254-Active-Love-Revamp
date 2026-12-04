import { useEffect, useState } from 'react'
import { getJSON, queryString } from '../api'
import FilterBar from '../components/FilterBar'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState'
import Icon from '../components/Icon'
import { Link, useSearchParams } from 'react-router-dom'
import { formatDate } from '../components/Records'
import { useDocumentMeta } from '../meta'

export default function FieldNotes() {
  const [searchParams] = useSearchParams()
  const [allNotes, setAllNotes] = useState([])
  const [notes, setNotes] = useState([])
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    year: '',
    visit: searchParams.get('visit') || '',
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useDocumentMeta('Field Notes | 254 Active Love', 'Community activities, visits, contributions and updates from 254 Active Love.')

  useEffect(() => {
    getJSON('field-notes/')
      .then(setAllNotes)
      .catch(() => {})
  }, [])

  useEffect(() => {
    let active = true
    const timeout = window.setTimeout(() => {
      setLoading(true)
      getJSON(`field-notes/${queryString(filters)}`)
        .then((data) => { if (active) setNotes(data) })
        .catch((requestError) => { if (active) setError(requestError.message) })
        .finally(() => { if (active) setLoading(false) })
    }, 200)
    return () => { active = false; window.clearTimeout(timeout) }
  }, [filters.search, filters.category, filters.year, filters.visit])

  const categories = [...new Set(allNotes.map((note) => note.category).filter(Boolean))].sort()
  const years = [...new Set(allNotes.map((note) => String(note.published_at || '').slice(0, 4)).filter((year) => year && year !== 'null'))].sort().reverse()

  return (
    <div className="page-shell">
      <header className="page-hero">
        <div className="container">
          <p className="kicker"><Icon name="notes" /> Field Notes</p>
          <h1 className="display">Updates from the work.</h1>
          <p className="lede">Read updates about activities, visits, community involvement and practical support from 254 Active Love.</p>
        </div>
      </header>
      <section className="content-section">
        <div className="container">
          <h2 className="sr-only">Field Notes</h2>
          <FilterBar
            search={filters.search}
            onSearch={(search) => setFilters((current) => ({ ...current, search }))}
            selects={[
              { label: 'Category', name: 'category', value: filters.category, options: categories, onChange: (category) => setFilters((current) => ({ ...current, category })) },
              { label: 'Visit', name: 'visit', value: filters.visit, options: ['Homes visited'], onChange: (visit) => setFilters((current) => ({ ...current, visit })) },
              { label: 'Year', name: 'year', value: filters.year, options: years, onChange: (year) => setFilters((current) => ({ ...current, year })) },
            ]}
            placeholder="Search Field Notes…"
          />
          {loading ? <LoadingState /> : error ? <ErrorState message={error} /> : notes.length === 0 ? (
            <EmptyState title="No matching Field Notes" message="Try a different search, or check back for new stories." />
          ) : (
            <div className="story-list">
              {notes.map((note) => (
                <Link className="story-row" key={note.id} to={`/field-notes/${note.slug}`}>
                  <span className="story-row__meta">{[note.category, formatDate(note.published_at)].filter(Boolean).join('  /  ')}</span>
                  <span className="story-row__title">{note.title}</span>
                  <span className="story-row__arrow" aria-hidden="true">↗</span>
                  {note.summary && <span className="story-row__summary">{note.summary}</span>}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
