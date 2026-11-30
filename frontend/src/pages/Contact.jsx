import { useEffect, useState } from 'react'
import { getJSON } from '../api'
import Icon from '../components/Icon'
import PageRenderer from '../components/PageRenderer'
import { EnquiryForm, NewsletterForm } from '../components/Forms'
import { useDocumentMeta } from '../meta'

export default function Contact() {
  const [page, setPage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getJSON('pages/contact/')
      .then((data) => { if (active) setPage(data) })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useDocumentMeta(page?.meta_title || 'Contact | 254 Active Love', page?.meta_description)

  return (
    <PageRenderer page={page} loading={loading} error={error}>
      <section className="content-section content-section--tint">
        <div className="container container--narrow">
          <EnquiryForm />
        </div>
      </section>
      <section className="content-section">
        <div className="container container--narrow">
          <p className="kicker"><Icon name="contact" /> Stay connected</p>
          <h2 className="display">Occasional updates, no noise.</h2>
          <p>Receive updates from 254 Active Love.</p>
          <NewsletterForm />
        </div>
      </section>
    </PageRenderer>
  )
}
