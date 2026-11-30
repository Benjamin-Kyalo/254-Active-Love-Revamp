import Icon from '../components/Icon'

export function StudioLoading({ label = 'Loading…' }) {
  return (
    <div className="studio-state studio-state--loading" role="status">
      <span className="studio-spinner" aria-hidden="true" />
      <Icon name="clock" />
      <span>{label}</span>
    </div>
  )
}

export function StudioError({ message = 'Something went wrong. Please try again.', onRetry, retryLabel = 'Try again' }) {
  return (
    <div className="studio-state studio-state--error" role="alert">
      <div>
        <strong><Icon name="warning" /> We could not load this section.</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button className="studio-btn studio-btn--secondary studio-btn--sm" type="button" onClick={onRetry}>
          <Icon name="history" /> {retryLabel}
        </button>
      )}
    </div>
  )
}

export function StudioEmpty({ title = 'Nothing here yet', message }) {
  return (
    <div className="studio-empty">
      <span className="studio-empty__icon"><Icon name="info" /></span>
      <strong>{title}</strong>
      {message && <p>{message}</p>}
    </div>
  )
}

export function StudioPageHeader({ eyebrow, title, description, actions, icon = 'tag' }) {
  return (
    <header className="studio-page-header">
      <div>
        {eyebrow && <p className="studio-page-header__eyebrow"><Icon name={icon} /> {eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="studio-page-header__description">{description}</p>}
      </div>
      {actions && <div className="studio-page-header__actions">{actions}</div>}
    </header>
  )
}
