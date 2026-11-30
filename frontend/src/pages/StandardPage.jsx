import { useEffect, useState } from 'react'
import { getJSON } from '../api'
import PageRenderer from '../components/PageRenderer'
import { useDocumentMeta } from '../meta'

export default function StandardPage({ slug, fallbackTitle }) {
  const [page, setPage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getJSON(`pages/${slug}/`)
      .then((data) => { if (active) setPage(data) })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug])

  useDocumentMeta(page?.meta_title || fallbackTitle, page?.meta_description)

  return <PageRenderer page={page} loading={loading} error={error} />
}
