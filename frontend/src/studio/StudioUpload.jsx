import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { postForm } from '../api'
import Icon from '../components/Icon'
import { StudioPageHeader } from './StudioState'

const EMPTY = {
  title: '',
  alt_text: '',
  notes: '',
  contains_children_faces: false,
  safeguarding_confirmed: false,
}

export default function StudioUpload() {
  const [values, setValues] = useState(EMPTY)
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const fileRef = useRef(null)

  const update = (name, value) => {
    setError('')
    setResult(null)
    setValues((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setResult(null)

    if (!values.title.trim()) {
      setError('Please add a title for this asset.')
      return
    }
    if (!file) {
      setError('Please choose a file to upload.')
      return
    }
    if (!values.safeguarding_confirmed) {
      setError('Please confirm the safeguarding check before uploading.')
      return
    }

    const formData = new FormData()
    formData.append('title', values.title.trim())
    formData.append('file', file)
    formData.append('alt_text', values.alt_text)
    formData.append('notes', values.notes)
    formData.append('contains_children_faces', values.contains_children_faces ? 'true' : 'false')
    formData.append('safeguarding_confirmed', 'true')

    setSaving(true)
    try {
      const data = await postForm('studio/upload/', formData)
      setResult(data ?? { detail: 'Upload complete.' })
      setValues(EMPTY)
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
    } catch (requestError) {
      if (requestError?.status === 503) {
        setError(requestError.message || 'Media storage is not configured. Please ask an administrator to enable it.')
      } else {
        setError(requestError.message || 'We could not upload this file. Please try again.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow="Media library"
        title="Upload media"
        description="Add an asset to the site with its safeguarding details."
        icon="upload"
        actions={
          <Link className="studio-btn studio-btn--secondary studio-btn--sm" to="/studio/resources/media-assets">
            <Icon name="grid" /> View media library
          </Link>
        }
      />

      <div className="studio-notice">
        <span className="studio-notice__icon"><Icon name="warning" /></span>
        <div>
          <strong>Safeguarding comes first</strong>
          <p>Confirm that you have checked the image before publishing. Flag any images containing children’s faces.</p>
        </div>
      </div>

      <form className="studio-form" onSubmit={handleSubmit}>
        <section className="studio-card" aria-label="Upload details">
          <div className="studio-card__header"><h2><Icon name="grid" /> Asset details</h2></div>
          <div className="studio-card__body">
            <div className="studio-form-grid">
              <div className="studio-field">
                <label className="studio-field__label" htmlFor="studio-upload-title"><Icon name="tag" /> Title <span aria-hidden="true">*</span></label>
                <input
                  id="studio-upload-title"
                  name="title"
                  value={values.title}
                  onChange={(event) => update('title', event.target.value)}
                  required
                />
              </div>

              <div className="studio-field studio-form-grid__item--wide">
                <label className="studio-field__label" htmlFor="studio-upload-file"><Icon name="upload" /> File <span aria-hidden="true">*</span></label>
                <input
                  ref={fileRef}
                  id="studio-upload-file"
                  name="file"
                  type="file"
                  onChange={(event) => { setError(''); setResult(null); setFile(event.target.files?.[0] ?? null) }}
                  required
                />
                {file && <small className="studio-field__hint">Selected: {file.name}</small>}
              </div>

              <div className="studio-field studio-form-grid__item--wide">
                <label className="studio-field__label" htmlFor="studio-upload-alt"><Icon name="info" /> Alt text</label>
                <input
                  id="studio-upload-alt"
                  name="alt_text"
                  value={values.alt_text}
                  onChange={(event) => update('alt_text', event.target.value)}
                />
                <small className="studio-field__hint">Describe the image for people using screen readers.</small>
              </div>

              <div className="studio-field studio-form-grid__item--wide">
                <label className="studio-field__label" htmlFor="studio-upload-notes"><Icon name="notes" /> Notes</label>
                <textarea
                  id="studio-upload-notes"
                  name="notes"
                  rows={4}
                  value={values.notes}
                  onChange={(event) => update('notes', event.target.value)}
                />
              </div>

              <div className="studio-field studio-field--check">
                <label className="studio-field__check" htmlFor="studio-upload-faces">
                  <input
                    id="studio-upload-faces"
                    name="contains_children_faces"
                    type="checkbox"
                    checked={values.contains_children_faces}
                    onChange={(event) => update('contains_children_faces', event.target.checked)}
                  />
                  <span><Icon name="warning" /> This asset contains children’s faces</span>
                </label>
              </div>

              <div className="studio-field studio-field--check">
                <label className="studio-field__check" htmlFor="studio-upload-confirm">
                  <input
                    id="studio-upload-confirm"
                    name="safeguarding_confirmed"
                    type="checkbox"
                    checked={values.safeguarding_confirmed}
                    onChange={(event) => update('safeguarding_confirmed', event.target.checked)}
                    required
                  />
                  <span><Icon name="shield" /> I have completed the safeguarding check <span aria-hidden="true">*</span></span>
                </label>
              </div>
            </div>
          </div>
        </section>

        {error && <div className="studio-alert studio-alert--error" role="alert">{error}</div>}
        {result && (
          <div className="studio-alert studio-alert--success" role="status">
            {result.title && <strong>{result.title}</strong>}
            {result.detail ? ` ${result.detail}` : ' Upload complete.'}
            {result.url && <a href={result.url} target="_blank" rel="noreferrer"> View asset</a>}
          </div>
        )}

        <div className="studio-form-actions">
          <button className="studio-btn studio-btn--primary" type="submit" disabled={saving}>
            <Icon name="upload" /> {saving ? 'Uploading…' : 'Upload asset'}
          </button>
          <Link className="studio-btn studio-btn--ghost" to="/studio"><Icon name="close" /> Cancel</Link>
        </div>
      </form>
    </div>
  )
}
