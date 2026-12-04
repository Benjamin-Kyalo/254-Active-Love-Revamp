import { useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'

const MIN_REASON = 10

export default function StudioOverride({
  request,
  resourceLabel = 'record',
  busy = false,
  onCancel,
  onConfirm,
}) {
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const panelRef = useRef(null)
  const reasonRef = useRef(null)
  const onCancelRef = useRef(onCancel)
  const busyRef = useRef(busy)
  onCancelRef.current = onCancel
  busyRef.current = busy

  useEffect(() => {
    if (!request) return undefined
    setReason('')
    setConfirmed(false)
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busyRef.current) {
        event.preventDefault()
        onCancelRef.current?.()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = panelRef.current?.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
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
    const timer = window.setTimeout(() => reasonRef.current?.focus(), 40)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.classList.remove('studio-no-scroll')
      window.clearTimeout(timer)
    }
  }, [request])

  if (!request) return null

  const records = Array.isArray(request.records) ? request.records : []
  const restrictions = Array.isArray(request.restrictions) ? request.restrictions : []
  const actionLabel = request.action === 'approve_safeguarding'
    ? 'Approve safeguarding'
    : 'Publish'
  const canSubmit = reason.trim().length >= MIN_REASON && confirmed && !busy

  return (
    <div
      className="studio-confirm-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel?.()
      }}
    >
      <section
        ref={panelRef}
        className="studio-confirm studio-confirm--danger studio-override"
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-override-title"
        aria-describedby="studio-override-description"
      >
        <header className="studio-confirm__header">
          <span className="studio-confirm__icon" aria-hidden="true"><Icon name="shield" /></span>
          <div>
            <h2 id="studio-override-title">Administrator override</h2>
            <p id="studio-override-description">
              {actionLabel} is normally blocked for this {resourceLabel}. An override is allowed
              for administrators, but it is recorded in the activity log.
            </p>
          </div>
        </header>

        <div className="studio-override__body">
          <div className="studio-override__section">
            <h3>What is being overridden</h3>
            <ul className="studio-override__restrictions">
              {restrictions.map((item) => (
                <li key={item}><Icon name="warning" /> {item}</li>
              ))}
            </ul>
            {records.length > 0 && (
              <ul className="studio-confirm__list">
                {records.slice(0, 6).map((record) => (
                  <li key={record.id}>{record.label}</li>
                ))}
                {records.length > 6 && <li>and {records.length - 6} more</li>}
              </ul>
            )}
          </div>

          <label className="studio-override__field" htmlFor="studio-override-reason">
            Reason for override
            <textarea
              id="studio-override-reason"
              ref={reasonRef}
              rows={3}
              value={reason}
              disabled={busy}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Explain what was checked and why this is safe to approve."
            />
          </label>
          <p className="studio-override__hint">
            {reason.trim().length < MIN_REASON
              ? `Add at least ${MIN_REASON} characters. This note is saved with the action.`
              : 'This note will appear in the activity log for this record.'}
          </p>

          <label className="studio-override__check">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>
              I have reviewed the evidence and take responsibility for overriding this safeguard.
            </span>
          </label>
        </div>

        <footer className="studio-confirm__actions">
          <button className="studio-btn studio-btn--ghost" type="button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            className="studio-btn studio-btn--danger"
            type="button"
            disabled={!canSubmit}
            onClick={() => onConfirm(reason.trim())}
          >
            {busy ? 'Working…' : `Override and ${actionLabel.toLowerCase()}`}
          </button>
        </footer>
      </section>
    </div>
  )
}
