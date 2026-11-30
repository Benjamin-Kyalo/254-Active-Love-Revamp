import Icon from './Icon'

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="async-state" role="status">
      <span className="spinner" aria-hidden="true" /> <Icon name="clock" /> {label}
    </div>
  )
}

export function ErrorState({ message = 'We could not load this section. Please try again.' }) {
  return (
    <div className="async-state async-state--error" role="alert">
      <Icon name="warning" /> {message}
    </div>
  )
}

export function EmptyState({ title = 'Nothing to show yet', message }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon"><Icon name="info" /></span>
      <h3>{title}</h3>
      {message && <p>{message}</p>}
    </div>
  )
}
