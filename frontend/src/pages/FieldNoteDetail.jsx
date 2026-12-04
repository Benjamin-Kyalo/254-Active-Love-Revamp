import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getJSON } from '../api'
import { LoadingState } from '../components/AsyncState'
import Icon, { iconForCategory } from '../components/Icon'
import { RelatedList, formatDate } from '../components/Records'
import { useDocumentMeta } from '../meta'

export default function FieldNoteDetail() {
  const { slug } = useParams()
  const [note, setNote] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    getJSON(`field-notes/${slug}/`)
      .then((data) => { if (active) setNote(data) })
      .catch((requestError) => { if (active) setError(requestError) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug])

  useDocumentMeta(note ? `${note.title} | Field Notes | 254 Active Love` : 'Field Note | 254 Active Love', note?.summary)

  if (loading) return <LoadingState label="Loading Field Note…" />

  const notFound = error?.status === 404 || (!error && !note)
  if (notFound || error) {
    return (
      <article className="page-shell">
        <header className="page-hero page-hero--article">
          <div className="container container--narrow">
            <p className="kicker"><Icon name="notes" /> Field Notes</p>
            <h1 className="display">{notFound ? 'Field Note not found' : 'Field Note unavailable'}</h1>
            <p className="lede">
              {notFound
                ? 'This Field Note is not available. It may still be in review.'
                : error.message}
            </p>
          </div>
        </header>
        <section className="content-section">
          <div className="container container--narrow">
            <p className="back-link"><Link to="/field-notes"><Icon name="arrowLeft" /> Back to all Field Notes</Link></p>
          </div>
        </section>
      </article>
    )
  }

  return (
    <article className="page-shell">
      <header className="page-hero page-hero--article">
        <div className="container container--narrow">
          <p className="kicker">
            <Icon name={note.category ? iconForCategory(note.category) : 'notes'} />
            Field Note {note.category ? `· ${note.category}` : ''}
          </p>
          <h1 className="display">{note.title}</h1>
          <p className="lede">{note.summary}</p>
          {note.published_at && <p className="record-card__meta"><Icon name="calendar" /> {formatDate(note.published_at)}</p>}
        </div>
      </header>
      <section className="content-section">
        <div className="container container--narrow">
          {note.home_visit && (
            <p className="visit-linked-home">
              <Icon name="home" /> Visit to{' '}
              <Link to={`/homes-we-visit/${note.home_visit.slug}`}>{note.home_visit.home_name}</Link>
              {note.home_visit.area ? `, ${note.home_visit.area}` : ''}
            </p>
          )}
          {note.body && <div className="prose" dangerouslySetInnerHTML={{ __html: note.body }} />}
          <RelatedList
            title="Linked activities"
            items={note.activities}
            renderItem={(item) => <span>{item.title} {item.activity_date && <small>({formatDate(item.activity_date)})</small>}</span>}
          />
          <RelatedList
            title="Linked contributions"
            items={note.contributions}
            renderItem={(item) => <span>{item.title} {item.formatted_amount && <small>({item.formatted_amount})</small>}</span>}
          />
          <RelatedList
            title="Linked reports"
            items={note.reports}
            renderItem={(item) => <span><Icon name="document" /> {item.title} {item.file_url && <a href={item.file_url} target="_blank" rel="noreferrer"> (open document)</a>}</span>}
          />
          <p className="back-link"><Link to="/field-notes"><Icon name="arrowLeft" /> Back to all Field Notes</Link></p>
        </div>
      </section>
    </article>
  )
}
