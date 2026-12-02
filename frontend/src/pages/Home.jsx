import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getJSON } from '../api'
import Icon from '../components/Icon'
import PageRenderer from '../components/PageRenderer'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState'
import { formatDate } from '../components/Records'
import { useDocumentMeta } from '../meta'

export default function Home() {
  const [page, setPage] = useState(null)
  const [notes, setNotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getJSON('pages/home/'), getJSON('field-notes/')])
      .then(([pageData, notesData]) => {
        if (!active) return
        setPage(pageData)
        setNotes(notesData.slice(0, 3))
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  useDocumentMeta(page?.meta_title, page?.meta_description)

  return (
    <PageRenderer page={page} loading={loading} error={error}>
      <section className="content-section content-section--dark">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="kicker kicker--light"><Icon name="notes" /> From the journal</p>
              <h2 className="display">The latest Field Notes.</h2>
            </div>
            <Link to="/field-notes" className="text-link">View all stories <Icon name="arrowRight" /></Link>
          </div>
          {loading ? <LoadingState /> : error ? <ErrorState message={error} /> : notes.length === 0 ? (
            <EmptyState title="No Field Notes yet" message="Stories will appear here once they are ready." />
          ) : (
            <div className="story-list">
              {notes.map((note) => (
                <Link className="story-row" key={note.id} to={`/field-notes/${note.slug}`}>
                  <span className="story-row__meta">{[note.category, formatDate(note.published_at)].filter(Boolean).join(' / ')}</span>
                  <span className="story-row__title">{note.title}</span>
                  <span className="story-row__arrow" aria-hidden="true">↗</span>
                  {note.summary && <span className="story-row__summary">{note.summary}</span>}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </PageRenderer>
  )
}
