import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon'
import StudioChip from './StudioChip'
import {
  humanLabel,
  previewMeta,
  previewStatus,
  previewSummary,
  recordTitle,
  studioResourceIcon,
} from './studioHelpers'

function isUpload(value) {
  if (value === null || value === undefined) return false
  if (typeof File !== 'undefined' && value instanceof File) return true
  return typeof Blob !== 'undefined' && value instanceof Blob
}

function imageValue(record, fields) {
  const candidates = fields.filter((field) => (
    field?.type === 'file' || /image|photo|logo|favicon|file/i.test(field?.name ?? '')
  ))
  for (const field of candidates) {
    const value = record?.[field.name]
    if (isUpload(value)) return value
    if (typeof value === 'string' && value.trim()) return value
    if (value && typeof value === 'object' && typeof value.url === 'string' && value.url) return value.url
  }
  return ''
}

export default function StudioPreview({ resource, record, fields = [], onClose }) {
  const [imageUrl, setImageUrl] = useState('')
  const source = useMemo(() => imageValue(record, fields), [record, fields])
  const status = previewStatus(record)
  const meta = previewMeta(record, fields)
  const title = recordTitle(record)

  useEffect(() => {
    if (isUpload(source)) {
      const url = URL.createObjectURL(source)
      setImageUrl(url)
      return () => URL.revokeObjectURL(url)
    }
    setImageUrl(typeof source === 'string' ? source : '')
    return undefined
  }, [source])

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    document.body.classList.add('studio-no-scroll')
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.body.classList.remove('studio-no-scroll')
    }
  }, [onClose])

  return (
    <div className="studio-preview-backdrop" onClick={onClose}>
      <section
        className="studio-preview"
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-preview-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="studio-preview__header">
          <div>
            <p className="studio-preview__eyebrow"><Icon name={studioResourceIcon(resource?.key)} /> {resource?.label ?? 'Record'} preview</p>
            <h2 id="studio-preview-title">{title}</h2>
          </div>
          <button className="studio-btn studio-btn--ghost studio-btn--sm" type="button" onClick={onClose}>
            <Icon name="close" /> Close
          </button>
        </header>

        <div className="studio-preview__body">
          <div className="studio-notice studio-notice--soft">
            <span className="studio-notice__icon"><Icon name="info" /></span>
            <div>
              <strong>Preview only</strong>
              <p>This shows the current form values. Nothing is published until you save, publish and complete the safeguarding check.</p>
            </div>
          </div>

          <article className="studio-preview__card">
            {imageUrl && (
              <img className="studio-preview__image" src={imageUrl} alt="" />
            )}
            <div className="studio-preview__content">
              <div className="studio-preview__badges">
                <StudioChip label={status.status} tone={status.tone} icon={status.approved ? 'check' : 'edit'} />
                <StudioChip
                  label={status.approved ? 'Safeguarding approved' : 'Safeguarding review'}
                  tone={status.approved ? 'positive' : 'warning'}
                  icon="shield"
                />
              </div>
              <h3>{title}</h3>
              <p className="studio-preview__summary">{previewSummary(record)}</p>
              {meta.length > 0 && (
                <dl className="studio-preview__meta">
                  {meta.map((item) => (
                    <div key={item.label}>
                      <dt>{item.label}</dt>
                      <dd>{item.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </article>

          <p className="studio-preview__hint">
            Fields shown: {fields.length ? fields.map((field) => humanLabel(field.name)).join(', ') : 'none available'}
          </p>
        </div>
      </section>
    </div>
  )
}
