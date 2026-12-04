import { useEffect, useRef } from 'react'
import Icon from '../components/Icon'

const TONES = {
  danger: { icon: 'warning', confirmClass: 'studio-btn--danger' },
  positive: { icon: 'check', confirmClass: 'studio-btn--primary' },
  neutral: { icon: 'info', confirmClass: 'studio-btn--primary' },
}

export default function StudioConfirm({
  open,
  title,
  description,
  details,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'neutral',
  busy = false,
  onConfirm,
  onCancel,
}) {
  const panelRef = useRef(null)
  const confirmRef = useRef(null)
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault()
        onCancelRef.current?.()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = panelRef.current?.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    document.body.classList.add('studio-no-scroll')
    const timer = window.setTimeout(() => confirmRef.current?.focus(), 40)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.classList.remove('studio-no-scroll')
      window.clearTimeout(timer)
    }
  }, [open, busy])

  if (!open) return null
  const config = TONES[tone] ?? TONES.neutral

  return (
    <div
      className="studio-confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel?.()
      }}
    >
      <section
        ref={panelRef}
        className={`studio-confirm studio-confirm--${tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-confirm-title"
        aria-describedby={description ? 'studio-confirm-description' : undefined}
      >
        <header className="studio-confirm__header">
          <span className="studio-confirm__icon" aria-hidden="true"><Icon name={config.icon} /></span>
          <div>
            <h2 id="studio-confirm-title">{title}</h2>
            {description && <p id="studio-confirm-description">{description}</p>}
          </div>
        </header>

        {details && <div className="studio-confirm__details">{details}</div>}

        <footer className="studio-confirm__actions">
          <button className="studio-btn studio-btn--ghost" type="button" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            className={`studio-btn ${config.confirmClass}`}
            type="button"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </footer>
      </section>
    </div>
  )
}
