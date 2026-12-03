import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { postFormWithProgress } from '../api'
import Icon from '../components/Icon'
import { StudioPageHeader } from './StudioState'

const MAX_BYTES = 20 * 1024 * 1024
const ACCEPTED_FILES = '.jpg,.jpeg,.png,.webp,.pdf,.mp4'
const ACCEPTED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'pdf', 'mp4'])
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp'])

function extensionOf(file) {
  const name = String(file?.name || '')
  return name.includes('.') ? name.split('.').pop().toLowerCase() : ''
}

export function titleFromFile(file) {
  if (!file?.name) return ''
  const base = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return base ? `${base.charAt(0).toUpperCase()}${base.slice(1)}` : ''
}

export function validateUploadFile(file) {
  if (!file) return 'Choose a file to upload.'
  if (!ACCEPTED_EXTENSIONS.has(extensionOf(file))) {
    return 'Use a JPG, PNG, WebP, PDF or MP4 file.'
  }
  if (file.size > MAX_BYTES) {
    return 'This file is larger than the 20 MB studio upload limit.'
  }
  if (!file.size) return 'This file is empty. Choose another file.'
  return ''
}

export function formatFileSize(bytes) {
  const size = Number(bytes) || 0
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`
}

function fileKind(file) {
  const extension = extensionOf(file)
  if (IMAGE_EXTENSIONS.has(extension)) return 'image'
  if (extension === 'mp4') return 'video'
  if (extension === 'pdf') return 'document'
  return 'file'
}

function fileIcon(kind) {
  if (kind === 'image') return 'image'
  if (kind === 'video') return 'video'
  if (kind === 'document') return 'document'
  return 'upload'
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `upload-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function statusLabel(item) {
  if (item.status === 'uploading') return `${item.progress || 0}%`
  if (item.status === 'done') return 'Uploaded'
  if (item.status === 'error') return 'Retry needed'
  if (item.status === 'invalid') return 'Not accepted'
  return 'Ready'
}

export default function StudioUpload() {
  const [items, setItems] = useState([])
  const [notes, setNotes] = useState('')
  const [safeguarding, setSafeguarding] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const inputRef = useRef(null)
  const objectUrls = useRef(new Set())

  useEffect(() => () => {
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url))
    objectUrls.current.clear()
  }, [])

  const updateItem = (id, patch) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  const revokePreview = (item) => {
    if (!item?.previewUrl) return
    URL.revokeObjectURL(item.previewUrl)
    objectUrls.current.delete(item.previewUrl)
  }

  const addFiles = (fileList) => {
    const files = Array.from(fileList || [])
    if (!files.length || uploading) return
    setError('')
    setNotice('')
    const additions = files.map((file) => {
      const validation = validateUploadFile(file)
      const kind = fileKind(file)
      const previewUrl = kind === 'image' ? URL.createObjectURL(file) : ''
      if (previewUrl) objectUrls.current.add(previewUrl)
      return {
        id: makeId(),
        file,
        kind,
        previewUrl,
        title: titleFromFile(file),
        alt_text: '',
        status: validation ? 'invalid' : 'queued',
        error: validation,
        progress: 0,
        result: null,
      }
    })
    setItems((current) => [...current, ...additions])
  }

  const removeItem = (item) => {
    if (uploading) return
    revokePreview(item)
    setItems((current) => current.filter((candidate) => candidate.id !== item.id))
  }

  const clearQueue = () => {
    if (uploading) return
    items.forEach(revokePreview)
    setItems([])
    setError('')
    setNotice('')
    if (inputRef.current) inputRef.current.value = ''
  }

  const clearCompleted = () => {
    if (uploading) return
    items.filter((item) => item.status === 'done').forEach(revokePreview)
    setItems((current) => current.filter((item) => item.status !== 'done'))
  }

  const retryItem = (item) => {
    if (uploading) return
    updateItem(item.id, { status: 'queued', error: '', progress: 0 })
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer?.files)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')

    if (!items.length) {
      setError('Drop files into the upload area or choose them from this computer.')
      return
    }
    if (items.some((item) => item.status === 'invalid')) {
      setError('Remove the files marked “Not accepted” before uploading the rest.')
      return
    }
    const pending = items.filter((item) => item.status === 'queued' || item.status === 'error')
    if (!pending.length) {
      setError('Everything in this queue has already been uploaded.')
      return
    }
    const untitled = pending.find((item) => !item.title.trim())
    if (untitled) {
      updateItem(untitled.id, { status: 'invalid', error: 'Add a title before uploading this file.' })
      setError('Every file needs a title before it can be uploaded.')
      return
    }
    if (!safeguarding) {
      setError('Confirm that you have permission to store these files and submit them for review.')
      return
    }

    setUploading(true)
    let uploaded = 0
    for (const item of pending) {
      updateItem(item.id, { status: 'uploading', progress: 0, error: '' })
      const formData = new FormData()
      formData.append('title', item.title.trim())
      formData.append('file', item.file)
      formData.append('alt_text', item.alt_text.trim() || item.title.trim())
      formData.append('notes', notes.trim())
      formData.append('safeguarding_confirmed', 'true')
      try {
        const data = await postFormWithProgress(
          'studio/upload/',
          formData,
          (progress) => updateItem(item.id, { progress }),
          { fallback: 'We could not upload this file. Check your connection and try again.' },
        )
        updateItem(item.id, {
          status: 'done',
          progress: 100,
          result: data ?? {},
          error: '',
        })
        uploaded += 1
      } catch (requestError) {
        updateItem(item.id, {
          status: 'error',
          error: requestError?.message || 'We could not upload this file. Please try again.',
        })
      }
    }
    setUploading(false)
    if (uploaded) {
      setNotice(
        `${uploaded} ${uploaded === 1 ? 'file is' : 'files are'} saved as draft media. ` +
        'Approve and publish each asset when you are ready.',
      )
      setSafeguarding(false)
    }
  }

  const queuedCount = items.filter((item) => item.status === 'queued' || item.status === 'error').length
  const doneCount = items.filter((item) => item.status === 'done').length

  return (
    <div className="studio-page studio-upload-page">
      <StudioPageHeader
        eyebrow="Media library"
        title="Upload media"
        description="Drop files from this computer, check the preview, then send them to the studio for review."
        icon="upload"
        actions={
          <>
            <Link className="studio-btn studio-btn--secondary studio-btn--sm" to="/studio/resources/media-assets">
              <Icon name="grid" /> Media library
            </Link>
            {items.length > 0 && (
              <button className="studio-btn studio-btn--ghost studio-btn--sm" type="button" onClick={clearQueue} disabled={uploading}>
                <Icon name="trash" /> Clear queue
              </button>
            )}
          </>
        }
      />

      <div className="studio-notice">
        <span className="studio-notice__icon"><Icon name="shield" /></span>
        <div>
          <strong>Upload does not mean approval to publish</strong>
          <p>Files are held as drafts until a safeguarding reviewer approves them. Do not upload images that show identifiable children’s faces.</p>
        </div>
      </div>

      <form className="studio-form studio-upload-form" onSubmit={handleSubmit}>
        <div
          className={`studio-dropzone${dragging ? ' studio-dropzone--active' : ''}${uploading ? ' is-disabled' : ''}`}
          role="button"
          tabIndex={uploading ? -1 : 0}
          aria-label="Choose files to upload"
          aria-disabled={uploading}
          onClick={() => { if (!uploading) inputRef.current?.click() }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              if (!uploading) inputRef.current?.click()
            }
          }}
          onDragEnter={(event) => {
            event.preventDefault()
            if (!uploading) setDragging(true)
          }}
          onDragOver={(event) => {
            event.preventDefault()
            if (!uploading) setDragging(true)
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
          }}
          onDrop={handleDrop}
        >
          <input
            ref={inputRef}
            id="studio-upload-files"
            className="studio-dropzone__input"
            type="file"
            accept={ACCEPTED_FILES}
            multiple
            disabled={uploading}
            onChange={(event) => {
              addFiles(event.target.files)
              event.target.value = ''
            }}
          />
          <span className="studio-dropzone__icon"><Icon name={dragging ? 'image' : 'upload'} /></span>
          <span className="studio-dropzone__copy">
            <strong>{dragging ? 'Drop to add these files' : 'Drag and drop files here'}</strong>
            <span>or <u>browse this computer</u> · JPG, PNG, WebP, PDF or MP4 · up to 20 MB each</span>
          </span>
          <span className="studio-dropzone__hint"><Icon name="plus" /> Add more files</span>
        </div>

        {items.length > 0 && (
          <section className="studio-card studio-upload-queue" aria-labelledby="studio-upload-queue-title">
            <div className="studio-card__header">
              <h2 id="studio-upload-queue-title"><Icon name="image" /> Upload queue <span>{items.length}</span></h2>
              {doneCount > 0 && (
                <button className="studio-btn studio-btn--ghost studio-btn--sm" type="button" onClick={clearCompleted} disabled={uploading}>
                  <Icon name="check" /> Clear uploaded
                </button>
              )}
            </div>
            <div className="studio-card__body">
              <ul className="studio-upload-list">
                {items.map((item) => (
                  <li className={`studio-upload-item studio-upload-item--${item.status}`} key={item.id}>
                    <div className="studio-upload-item__thumb">
                      {item.previewUrl ? (
                        <img src={item.previewUrl} alt="" />
                      ) : (
                        <span><Icon name={fileIcon(item.kind)} /></span>
                      )}
                    </div>

                    <div className="studio-upload-item__body">
                      <div className="studio-upload-item__top">
                        <label className="studio-upload-item__title">
                          <span className="studio-sr-only">Title for {item.file.name}</span>
                          <input
                            type="text"
                            value={item.title}
                            placeholder="Give this file a title"
                            disabled={uploading || item.status === 'done'}
                            onChange={(event) => updateItem(item.id, { title: event.target.value, error: '' })}
                          />
                        </label>
                        <span className={`studio-upload-item__status is-${item.status}`}>
                          {item.status === 'done' && <Icon name="check" />}
                          {item.status === 'error' && <Icon name="warning" />}
                          {statusLabel(item)}
                        </span>
                      </div>

                      <div className="studio-upload-item__meta">
                        <span>{item.file.name}</span>
                        <span>{formatFileSize(item.file.size)}</span>
                      </div>

                      {item.kind === 'image' && item.status !== 'done' && (
                        <label className="studio-upload-item__alt">
                          <span className="studio-sr-only">Alternative text for {item.file.name}</span>
                          <input
                            type="text"
                            value={item.alt_text}
                            placeholder="Alt text for screen readers (optional — the title is used if blank)"
                            disabled={uploading || item.status === 'invalid'}
                            onChange={(event) => updateItem(item.id, { alt_text: event.target.value })}
                          />
                        </label>
                      )}

                      {item.status === 'uploading' && (
                        <div
                          className="studio-upload-progress"
                          role="progressbar"
                          aria-valuemin="0"
                          aria-valuemax="100"
                          aria-valuenow={item.progress || 0}
                          aria-label={`Uploading ${item.file.name}`}
                        >
                          <span style={{ width: `${item.progress || 0}%` }} />
                        </div>
                      )}

                      {item.error && <p className="studio-upload-item__error" role="alert">{item.error}</p>}

                      {item.result && (
                        <div className="studio-upload-item__result">
                          <span><Icon name="check" /> Draft created</span>
                          {item.result.id && (
                            <Link to={`/studio/resources/media-assets/${item.result.id}`}>
                              Review &amp; publish <Icon name="arrowRight" />
                            </Link>
                          )}
                          {(item.result.preview_url || item.result.file_url) && (
                            <a href={item.result.preview_url || item.result.file_url} target="_blank" rel="noreferrer">
                              Open file <Icon name="external" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="studio-upload-item__actions">
                      {item.status === 'error' && (
                        <button className="studio-btn studio-btn--ghost studio-btn--sm" type="button" onClick={() => retryItem(item)} disabled={uploading}>
                          <Icon name="refresh" /> Retry
                        </button>
                      )}
                      <button
                        className="studio-upload-item__remove"
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={() => removeItem(item)}
                        disabled={uploading}
                      >
                        <Icon name="close" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section className="studio-card" aria-label="Upload details">
          <div className="studio-card__header"><h2><Icon name="notes" /> Optional details</h2></div>
          <div className="studio-card__body">
            <div className="studio-form-grid">
              <div className="studio-field studio-form-grid__item--wide">
                <label className="studio-field__label" htmlFor="studio-upload-notes"><Icon name="notes" /> Notes for reviewers</label>
                <textarea
                  id="studio-upload-notes"
                  name="notes"
                  rows={3}
                  value={notes}
                  placeholder="Shared with every file in this queue — for example where the files came from or consent details."
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>

              <div className="studio-field studio-field--check studio-form-grid__item--wide">
                <label className="studio-field__check" htmlFor="studio-upload-confirm">
                  <input
                    id="studio-upload-confirm"
                    name="safeguarding_confirmed"
                    type="checkbox"
                    checked={safeguarding}
                    onChange={(event) => setSafeguarding(event.target.checked)}
                    required
                  />
                  <span><Icon name="shield" /> I confirm I have permission to store every file in this queue and submit it for review. <span aria-hidden="true">*</span></span>
                </label>
              </div>
            </div>
          </div>
        </section>

        {error && <div className="studio-alert studio-alert--error" role="alert">{error}</div>}
        {notice && (
          <div className="studio-alert studio-alert--success studio-upload-result" role="status">
            <div>{notice}</div>
            <div className="studio-upload-result__actions">
              <Link className="studio-btn studio-btn--secondary studio-btn--sm" to="/studio/resources/media-assets">
                <Icon name="grid" /> Review in media library
              </Link>
            </div>
          </div>
        )}

        <div className="studio-form-actions">
          <button className="studio-btn studio-btn--primary" type="submit" disabled={uploading || !items.length}>
            <Icon name="upload" />
            {uploading ? 'Uploading…' : `Upload ${queuedCount || 'files'}${queuedCount === 1 ? ' file' : queuedCount ? ' files' : ''}`}
          </button>
          <Link className="studio-btn studio-btn--ghost" to="/studio"><Icon name="close" /> Cancel</Link>
        </div>
      </form>
    </div>
  )
}
