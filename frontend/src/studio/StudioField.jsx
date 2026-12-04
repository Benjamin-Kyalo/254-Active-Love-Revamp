import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getJSON, patchJSON, postForm, postJSON } from '../api'
import Icon from '../components/Icon'
import StudioOverride from './StudioOverride'
import { humanLabel, studioFieldIcon, toInputValue } from './studioHelpers'

const INPUT_TYPES = {
  text: 'text',
  password: 'password',
  email: 'email',
  url: 'url',
  number: 'number',
  date: 'date',
  datetime: 'datetime-local',
}

function approvedImageSrc(item) {
  if (!item) return ''
  if (!String(item.content_type || '').startsWith('image/')) return ''
  if (String(item.status || '').toLowerCase() !== 'published') return ''
  if (!item.safeguarding_approved) return ''
  return item.file_url || ''
}

function useApprovedMedia(open) {
  const [items, setItems] = useState([])
  const [state, setState] = useState('idle')
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!open || state !== 'idle') return undefined
    let active = true
    setState('loading')
    getJSON('studio/media-assets/')
      .then((data) => {
        if (!active) return
        const list = Array.isArray(data) ? data : data?.results ?? []
        setItems(list.filter((item) => approvedImageSrc(item)))
        setState('ready')
      })
      .catch(() => {
        if (!active) return
        setItems([])
        setState('error')
      })
    return () => { active = false }
  }, [open, state, reloadToken])

  const reload = () => {
    setState('idle')
    setReloadToken((current) => current + 1)
  }

  return { items, state, reload }
}

function titleFromFileName(fileName) {
  const base = String(fileName || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return base ? `${base.charAt(0).toUpperCase()}${base.slice(1)}` : 'Visit photo'
}

export default function StudioField({
  field,
  value,
  onChange,
  error,
  choices = [],
  loadingOptions = false,
  disabled = false,
  allowUpload = false,
  idPrefix = 'studio-field',
}) {
  const name = field?.name ?? ''
  const type = String(field?.type ?? 'text').toLowerCase()
  const label = field?.label ?? humanLabel(name)
  const fieldIcon = studioFieldIcon(field)
  const inputId = `${idPrefix}-${name}`
  const errorId = error ? `${inputId}-error` : undefined
  const hintId = field?.help_text ? `${inputId}-hint` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined
  const common = {
    id: inputId,
    name,
    disabled,
    'aria-invalid': Boolean(error),
    'aria-describedby': describedBy,
  }
  if (field?.autoComplete) common.autoComplete = field.autoComplete
  const errorText = Array.isArray(error) ? error[0] : error
  const [mediaOpen, setMediaOpen] = useState(false)
  const { items: mediaItems, state: mediaState, reload: reloadMedia } = useApprovedMedia(mediaOpen)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [overrideRequest, setOverrideRequest] = useState(null)
  const fileInputRef = useRef(null)

  const finishMediaAsset = async (assetId) => {
    const endpoint = `studio/media-assets/${encodeURIComponent(assetId)}/`
    let asset = await getJSON(endpoint)
    if (!asset.safeguarding_approved) {
      try {
        await patchJSON(endpoint, { safeguarding_approved: true })
      } catch (requestError) {
        if (requestError?.data?.override) {
          setOverrideRequest({ ...requestError.data.override, assetId })
          return
        }
        throw requestError
      }
      asset = await getJSON(endpoint)
    }
    if (String(asset.status || '').toLowerCase() !== 'published') {
      try {
        await patchJSON(endpoint, { status: 'published' })
      } catch (requestError) {
        if (requestError?.data?.override) {
          setOverrideRequest({ ...requestError.data.override, assetId })
          return
        }
        throw requestError
      }
      asset = await getJSON(endpoint)
    }
    const src = asset.file_url || asset.preview_url || ''
    if (src) onChange(name, src)
    reloadMedia()
    setMediaOpen(false)
  }

  const handleUpload = async (file) => {
    if (!file) return
    setUploading(true)
    setUploadError('')
    try {
      const formData = new FormData()
      formData.append('title', titleFromFileName(file.name))
      formData.append('file', file)
      formData.append('alt_text', titleFromFileName(file.name))
      formData.append('notes', 'Uploaded from a Studio record form.')
      formData.append('safeguarding_confirmed', 'true')
      const created = await postForm('studio/upload/', formData)
      if (!created?.id) throw new Error('The upload did not return a media record.')
      await finishMediaAsset(created.id)
    } catch (requestError) {
      setUploadError(requestError?.message || 'We could not upload this photo. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const handleOverride = async (reason) => {
    if (!overrideRequest) return
    const assetId = overrideRequest.assetId
    setUploading(true)
    setUploadError('')
    try {
      await postJSON('studio/override/', {
        resource: overrideRequest.resource,
        ids: overrideRequest.ids,
        action: overrideRequest.action,
        reason,
      })
      setOverrideRequest(null)
      await finishMediaAsset(assetId)
    } catch (requestError) {
      setUploadError(requestError?.message || 'We could not record this override. Please try again.')
      setOverrideRequest(null)
    } finally {
      setUploading(false)
    }
  }

  let control

  if (type === 'boolean') {
    control = (
      <label className="studio-field__check" htmlFor={inputId}>
        <input
          {...common}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(name, event.target.checked)}
        />
        <span>
          {fieldIcon && <Icon name={fieldIcon} className="studio-field__label-icon" />}
          {label}{field?.required && <span aria-hidden="true"> *</span>}
        </span>
      </label>
    )
  } else if (type === 'textarea') {
    control = (
      <textarea
        {...common}
        rows={4}
        value={value ?? ''}
        onChange={(event) => onChange(name, event.target.value)}
      />
    )
  } else if (type === 'select' || type === 'relation') {
    control = (
      <select
        {...common}
        value={value ?? ''}
        onChange={(event) => onChange(name, event.target.value)}
      >
        <option value="">{loadingOptions ? 'Loading options…' : `Select ${label.toLowerCase()}…`}</option>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>{choice.label}</option>
        ))}
      </select>
    )
  } else if (type === 'file') {
    control = (
      <div className="studio-field__file">
        <input
          {...common}
          type="file"
          onChange={(event) => onChange(name, event.target.files?.[0] ?? null)}
        />
        {typeof value === 'string' && value && (
          <a className="studio-field__current-file" href={value} target="_blank" rel="noreferrer">
            Current file
          </a>
        )}
      </div>
    )
  } else if (field?.widget === 'color') {
    const hex = toInputValue('color', value)
    control = (
      <div className="studio-field__color">
        <input
          type="color"
          aria-label={`${label} colour picker`}
          disabled={disabled}
          value={hex || '#000000'}
          onChange={(event) => onChange(name, event.target.value)}
        />
        <input
          {...common}
          type="text"
          placeholder="#213f36"
          value={value ?? ''}
          onChange={(event) => onChange(name, event.target.value)}
        />
      </div>
    )
  } else if (field?.widget === 'media') {
    control = (
      <div className="studio-field__media">
        <div className="studio-field__media-row">
          <input
            {...common}
            type="url"
            placeholder="/media/… or https://…"
            value={value ?? ''}
            onChange={(event) => onChange(name, event.target.value)}
          />
          <button
            className="studio-btn studio-btn--secondary studio-btn--sm"
            type="button"
            onClick={() => setMediaOpen((open) => !open)}
            disabled={disabled}
            aria-expanded={mediaOpen}
          >
            <Icon name="image" /> {mediaOpen ? 'Hide library' : 'Choose image'}
          </button>
        </div>
        {allowUpload && (
          <div className="studio-field__media-upload">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="studio-sr-only"
              disabled={disabled || uploading}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null
                event.target.value = ''
                handleUpload(file)
              }}
            />
            <button
              className="studio-btn studio-btn--ghost studio-btn--sm"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || uploading}
            >
              <Icon name="upload" /> {uploading ? 'Uploading and checking…' : 'Upload a new photo'}
            </button>
            <span className="studio-field__media-hint">
              Uploads and publishes the photo for website use. Only upload photos you have permission to share.
            </span>
          </div>
        )}
        {uploadError && <p className="studio-field__media-error" role="alert">{uploadError}</p>}
        {overrideRequest && (
          <StudioOverride
            request={overrideRequest}
            resourceLabel="media file"
            busy={uploading}
            onCancel={() => { if (!uploading) setOverrideRequest(null) }}
            onConfirm={handleOverride}
          />
        )}
        {mediaOpen && (
          <div className="studio-media-picker">
            {mediaState === 'loading' && <p>Loading published images…</p>}
            {mediaState === 'error' && (
              <p>
                The media library could not be loaded.{' '}
                <Link to="/studio/resources/media-assets">Open the media library</Link>.
              </p>
            )}
            {mediaState === 'ready' && mediaItems.length === 0 && (
              <p>
                No approved images yet. <Link to="/studio/upload">Upload an image</Link>, then
                approve and publish it before attaching it here.
              </p>
            )}
            {mediaItems.length > 0 && (
              <ul className="studio-media-picker__grid">
                {mediaItems.map((item) => {
                  const src = approvedImageSrc(item)
                  return (
                    <li key={item.id}>
                      <button
                        className={`studio-media-picker__item${value === src ? ' is-selected' : ''}`}
                        type="button"
                        onClick={() => {
                          onChange(name, src)
                          setMediaOpen(false)
                        }}
                      >
                        <img src={src} alt="" loading="lazy" />
                        <span>{item.title || item.alt_text || 'Image'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="studio-media-picker__hint">
              <Link to="/studio/upload">Upload a new image</Link>
              {' · '}
              <Link to="/studio/resources/media-assets">Manage media</Link>
            </p>
          </div>
        )}
      </div>
    )
  } else {
    control = (
      <input
        {...common}
        type={INPUT_TYPES[type] ?? 'text'}
        step={type === 'number' ? 'any' : undefined}
        value={toInputValue(type, value)}
        onChange={(event) => onChange(name, event.target.value)}
      />
    )
  }

  return (
    <div className={`studio-field${error ? ' studio-field--error' : ''}`}>
      {type !== 'boolean' && (
        <label className="studio-field__label" htmlFor={inputId}>
          {fieldIcon && <Icon name={fieldIcon} className="studio-field__label-icon" />}
          {label}{field?.required && <span aria-hidden="true"> *</span>}
        </label>
      )}
      {control}
      {field?.help_text && <small className="studio-field__hint" id={hintId}>{field.help_text}</small>}
      {errorText && <small className="studio-field__error" id={errorId}>{errorText}</small>}
    </div>
  )
}
