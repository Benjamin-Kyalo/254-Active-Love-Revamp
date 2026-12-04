import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { getJSON } from '../api'
import Icon from '../components/Icon'
import StudioChip from './StudioChip'
import { StudioEmpty, StudioError, StudioLoading, StudioPageHeader } from './StudioState'
import {
  dashboardList,
  displayValue,
  formatStudioDateTime,
  objectLabel,
  quickActions,
  recordTitle,
  studioActionIcon,
  studioResourceIcon,
  toneClass,
} from './studioHelpers'

const metricIcons = {
  'Published pages': 'page',
  'Published Field Notes': 'notes',
  'New submissions': 'inbox',
  'Safeguarding review': 'shield',
}

function recordMeta(record) {
  const value = record?.created_at ?? record?.updated_at ?? record?.date ?? record?.resource ?? record?.group
  return value ? displayValue(value) : ''
}

function RecordLink({ record }) {
  const title = recordTitle(record)
  const to = record?.to ?? (String(record?.url ?? '').startsWith('/') ? record.url : '')
  const url = !to ? record?.url : ''
  const content = (
    <>
      <span className="studio-list__title"><Icon name={studioResourceIcon(record?.resourceKey)} /> {title}</span>
      {recordMeta(record) && <span className="studio-list__meta">{recordMeta(record)}</span>}
    </>
  )
  if (to) return <Link className="studio-list__link" to={to}>{content}</Link>
  if (url) return <a className="studio-list__link" href={url}>{content}</a>
  return <div className="studio-list__link">{content}</div>
}

function MetricCard({ metric }) {
  const url = metric?.url
  const content = (
    <>
      <span className="studio-metric__label"><Icon name={metricIcons[metric?.label] || 'grid'} /> {metric?.label || 'Metric'}</span>
      <strong className="studio-metric__value">{displayValue(metric?.value)}</strong>
      {metric?.note && <span className="studio-metric__note">{metric.note}</span>}
    </>
  )
  const className = `studio-metric ${toneClass(metric?.tone)}`
  if (url) {
    const href = String(url)
    if (href.startsWith('/')) {
      return <Link className={className} to={href}>{content}</Link>
    }
    return <a className={className} href={href}>{content}</a>
  }
  return <div className={className}>{content}</div>
}

function QuickAction({ action }) {
  const content = (
    <>
      <strong><Icon name="arrowRight" /> {action.label}</strong>
      {action.description && <span>{action.description}</span>}
    </>
  )
  if (action.to) return <Link className="studio-action" to={action.to}>{content}</Link>
  if (action.url) return <a className="studio-action" href={action.url}>{content}</a>
  return <div className="studio-action">{content}</div>
}

export default function StudioDashboard() {
  const { manifest } = useOutletContext() ?? {}
  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getJSON('studio/dashboard/')
      setDashboard(data ?? {})
    } catch (requestError) {
      setError(requestError)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (loading) return <StudioLoading label="Loading dashboard…" />
  if (error) return <StudioError message={error.message} onRetry={load} />

  const metrics = dashboardList(dashboard?.metrics)
  const recent = dashboardList(dashboard?.recent_records)
  const attention = dashboardList(dashboard?.attention)
  const actions = quickActions(dashboard)
  const activity = dashboardList(dashboard?.recent_activity)
  const pending = dashboard?.pending_review
  const hasPending = pending !== null && pending !== undefined && pending !== ''
  const resourceFor = (key) => manifest?.resources?.find((resource) => resource.key === key)
  const can = (key, method = 'GET') => Boolean(resourceFor(key)?.allowedMethods?.includes(method))
  const shortcuts = [
    can('home-visits') && {
      label: 'Home visits',
      description: 'Add visit stories and photos',
      to: '/studio/visits',
      icon: 'home',
    },
    can('media-assets', 'POST') && {
      label: 'Upload media',
      description: 'Add files from this computer',
      to: '/studio/upload',
      icon: 'upload',
    },
    can('media-assets') && {
      label: 'Media library',
      description: 'Approve and publish assets',
      to: '/studio/resources/media-assets',
      icon: 'image',
    },
    can('themes', 'POST') && {
      label: 'Appearance',
      description: 'Preview and apply themes',
      to: '/studio/appearance',
      icon: 'palette',
    },
    can('settings') && {
      label: 'Site settings',
      description: 'Contact details and links',
      to: '/studio/resources/settings',
      icon: 'settings',
    },
  ].filter(Boolean)

  return (
    <div className="studio-page studio-dashboard">
      <StudioPageHeader
        eyebrow="Overview"
        title="Studio dashboard"
        description="A live view of the content and requests across your site."
        icon="dashboard"
      />

      {shortcuts.length > 0 && (
        <nav className="studio-shortcuts" aria-label="Workspace shortcuts">
          {shortcuts.map((shortcut) => (
            <Link className="studio-shortcut" to={shortcut.to} key={shortcut.to}>
              <span className="studio-shortcut__icon"><Icon name={shortcut.icon} /></span>
              <span>
                <strong>{shortcut.label}</strong>
                <small>{shortcut.description}</small>
              </span>
              <Icon name="arrowRight" />
            </Link>
          ))}
        </nav>
      )}

      {hasPending && (
        <div className="studio-notice">
          <span className="studio-notice__icon"><Icon name="warning" /></span>
          <div>
            <strong>{displayValue(pending)} waiting for review</strong>
            <p>Records that need a safeguarding or editorial check are listed in Needs attention.</p>
          </div>
        </div>
      )}

      {metrics.length > 0 && (
        <section className="studio-section" aria-labelledby="studio-metrics-title">
          <h2 id="studio-metrics-title" className="studio-section__title"><Icon name="grid" /> At a glance</h2>
          <div className="studio-metrics">
            {metrics.map((metric, index) => (
              <MetricCard key={`${metric?.label ?? 'metric'}-${index}`} metric={metric} />
            ))}
          </div>
        </section>
      )}

      {actions.length > 0 && (
        <section className="studio-section" aria-labelledby="studio-actions-title">
          <h2 id="studio-actions-title" className="studio-section__title"><Icon name="plus" /> Quick actions</h2>
          <div className="studio-actions">
            {actions.map((action, index) => (
              <QuickAction key={`${action.label}-${index}`} action={action} />
            ))}
          </div>
        </section>
      )}

      <div className="studio-columns">
        <section className="studio-card" aria-labelledby="studio-recent-title">
          <div className="studio-card__header">
            <h2 id="studio-recent-title"><Icon name="list" /> Recent records</h2>
          </div>
          {recent.length ? (
            <ul className="studio-list">
              {recent.map((record, index) => (
                <li className="studio-list__item" key={record?.id ?? `${recordTitle(record)}-${index}`}>
                  <RecordLink record={record} />
                  {record?.status && <StudioChip value={record.status} />}
                </li>
              ))}
            </ul>
          ) : (
            <StudioEmpty title="No recent records" message="New and updated records will appear here." />
          )}
        </section>

        <section className="studio-card" aria-labelledby="studio-attention-title">
          <div className="studio-card__header">
            <h2 id="studio-attention-title"><Icon name="warning" /> Needs attention</h2>
          </div>
          {attention.length ? (
            <ul className="studio-list">
              {attention.map((record, index) => (
                <li className="studio-list__item" key={record?.id ?? `${recordTitle(record)}-${index}`}>
                  <RecordLink record={record} />
                  {(record?.status || record?.reason || objectLabel(record)) && (
                    <StudioChip value={record?.reason ?? record?.status ?? objectLabel(record)} />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <StudioEmpty title="Nothing needs attention" message="There are no flagged records right now." />
          )}
        </section>
      </div>

      <section className="studio-card" aria-labelledby="studio-activity-title">
        <div className="studio-card__header">
          <h2 id="studio-activity-title"><Icon name="history" /> Recent activity</h2>
          <Link className="studio-btn studio-btn--secondary studio-btn--sm" to="/studio/logs">
            <Icon name="history" /> View all logs
          </Link>
        </div>
        {activity.length ? (
          <ul className="studio-list">
            {activity.map((log, index) => (
              <li className="studio-list__item" key={log?.id ?? `${log?.action}-${index}`}>
                <div className="studio-list__link">
                  <span className="studio-list__title">{log?.summary || log?.actionLabel}</span>
                  <span className="studio-list__meta">
                    <Icon name={studioResourceIcon(log?.resourceKey)} /> {log?.resource || 'Studio'} · {formatStudioDateTime(log?.created_at)}
                  </span>
                </div>
                <StudioChip value={log?.action} label={log?.actionLabel} icon={studioActionIcon(log?.action)} />
              </li>
            ))}
          </ul>
        ) : (
          <StudioEmpty title="No studio activity yet" message="Actions in the studio will be recorded here." />
        )}
      </section>
    </div>
  )
}
