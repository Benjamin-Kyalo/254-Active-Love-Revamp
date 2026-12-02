import { Link } from 'react-router-dom'
import Icon, { iconForCategory } from './Icon'

export function formatDate(value) {
  if (!value) return ''
  const raw = String(value)
  const date = new Date(raw.includes('T') ? raw : `${raw}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export function RecordCard({ to, title, meta, summary, children, badge }) {
  const content = (
    <>
      <div className="record-card__top">
        {badge && <span className="badge"><Icon name={iconForCategory(badge)} /> {badge}</span>}
        {meta && <span className="record-card__meta"><Icon name="calendar" /> {meta}</span>}
      </div>
      <h3>{title}</h3>
      {summary && <p>{summary}</p>}
      {children}
      {to && <span className="record-card__link">Read more <Icon name="arrowRight" /></span>}
    </>
  )
  return to ? <Link to={to} className="record-card" data-tilt>{content}</Link> : <article className="record-card">{content}</article>
}

export function RelatedList({ title, items = [], renderItem }) {
  if (!items.length) return null
  return (
    <section className="related-block">
      <h2><Icon name="list" /> {title}</h2>
      <ul className="related-list">
        {items.map((item) => (
          <li key={item.id}>{renderItem ? renderItem(item) : <span>{item.title}</span>}</li>
        ))}
      </ul>
    </section>
  )
}
