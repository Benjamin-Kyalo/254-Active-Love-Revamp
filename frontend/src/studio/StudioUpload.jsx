import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { postForm } from '../api'
import Icon from '../components/Icon'
import { StudioPageHeader } from './StudioState'

const EMPTY = {
  title: '',
  alt_text: '',
  notes: '',
  safeguarding_confirmed: false,
}

const ACCEPTED_FILES = '.jpg,.jpeg,.png,.webp,.pdf,.mp4'

function titleFromFile(file) {
  if (!file?.name) return ''
  const base = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return base ? `${base.charAt(0).toUpperCase()}${base.slice(1)}` : ''
}

export default function StudioUpload() {
  const [values, setValues] = useState(EMPTY)
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const fileRef = useRef(null)
  const autoTitleRef = useRef('')

  const update = (name, value) => {
    setError('')
    setResult(null)
    setValues((current) => ({ ...current, [name]: value }))
  }

  const chooseFile = (nextFile) => {
    setError('')
    setResult(null)
    setFile(nextFile)
    setValues((current) => {
      const currentTitle = current.title.trim()
      const shouldAutoTitle = !currentTitle || currentTitle === autoTitleRef.current
      if (!shouldAutoTitle) return current
      const nextTitle = titleFromFile(nextFile)
      autoTitleRef.current = nextTitle
      return { ...current, title: nextTitle }
    })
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
      setError('Please confirm that you have permission to store this file and submit it for review.')
      return
    }

    const formData = new FormData()
    formData.append('title', values.title.trim())
    formData.append('file', file)
    formData.append('alt_text', values.alt_text)
    formData.append('notes', values.notes)
    formData.append('safeguarding_confirmed', 'true')

    setSaving(true)
    try {
      const data = await postForm('studio/upload/', formData)
      setResult(data ?? { detail: 'Upload complete.' })
      setValues(EMPTY)
      setFile(null)
      autoTitleRef.current = ''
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
        <span className="studio-notice__icon"><Icon name="shield" /></span>
        <div>
          <strong>Upload does not mean approval to publish</strong>
          <p>Files are held as drafts until a safeguarding reviewer approves them. Do not upload images that show identifiable children’s faces.</p>
        </div>
      </div>

      <form className="studio-form" onSubmit={handleSubmit}>
        <section className="studio-card" aria-label="Upload details">
          <div className="studio-card__header"><h2><Icon name="grid" /> Asset details</h2></div>
          <div className="studio-card__body">
            <div className="studio-form-grid">
              <div className="studio-field studio-form-grid__item--wide">
                <label className="studio-field__label" htmlFor="studio-upload-file"><Icon name="upload" /> Choose a file from this computer <span aria-hidden="true">*</span></label>
                <input
                  ref={fileRef}
                  id="studio-upload-file"
                  name="file"
                  type="file"
                  accept={ACCEPTED_FILES}
                  onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
                  required
                />
                <small className="studio-field__hint">JPG, PNG, WebP, PDF or MP4. The title is filled in from the file name.</small>
                {file && (
                  <small className="studio-field__hint">
                    Selected: {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                  </small>
                )}
              </div>

              <div className="studio-field">
                <label className="studio-field__label" htmlFor="studio-upload-title"><Icon name="tag" /> Title <span aria-hidden="true">*</span></label>
                <input
                  id="studio-upload-title"
                  name="title"
                  value={values.title}
                  placeholder="Filled from the file name"
                  onChange={(event) => update('title', event.target.value)}
                  required
                />
              </div>

              <details className="studio-upload-extra studio-form-grid__item--wide">
                <summary><Icon name="notes" /> Add alt text or notes (optional)</summary>
                <div className="studio-form-grid">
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
                      rows={3}
                      value={values.notes}
                      onChange={(event) => update('notes', event.target.value)}
                    />
                  </div>
                </div>
              </details>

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
                  <span><Icon name="shield" /> I confirm I have permission to store this file and submit it for review. <span aria-hidden="true">*</span></span>
                </label>
              </div>
            </div>
          </div>
        </section>

        {error && <div className="studio-alert studio-alert--error" role="alert">{error}</div>}
        {result && (
          <div className="studio-alert studio-alert--success studio-upload-result" role="status">
            <div>
              {result.title && <strong>{result.title}</strong>}
              {result.detail
                ? ` ${result.detail}`
                : ' is saved as a draft. Approve and publish it from the media library when you are ready.'}
            </div>
            <div className="studio-upload-result__actions">
              {result.id && (
                <Link className="studio-btn studio-btn--primary studio-btn--sm" to={`/studio/resources/media-assets/${result.id}`}>
                  <Icon name="check" /> Review & publish
                </Link>
              )}
              {result.preview_url && (
                <a className="studio-btn studio-btn--secondary studio-btn--sm" href={result.preview_url} target="_blank" rel="noreferrer">
                  <Icon name="image" /> Open file
                </a>
              )}
              <Link className="studio-btn studio-btn--ghost studio-btn--sm" to="/studio/resources/media-assets">
                <Icon name="grid" /> Media library
              </Link>
            </div>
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
