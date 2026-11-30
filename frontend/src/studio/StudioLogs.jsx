import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getJSON, queryString } from '../api'
import Icon from '../components/Icon'
import StudioChip from './StudioChip'
import { StudioEmpty, StudioError, StudioLoading, StudioPageHeader } from './StudioState'
import {
  displayValue,
  formatStudioDateTime,
  normaliseList,
  resourcePath,
  studioActionIcon,
  studioResourceIcon,
} from './studioHelpers'

function ChangeList({ changes }) {
  if (!Array.isArray(changes) || !changes.length) {
    return <span className="studio-log__muted">No field changes recorded</span>
  }
  return (
    <details className="studio-log__details">
      <summary><Icon name="list" /> {changes.length} change{changes.length === 1 ? '' : 's'}</summary>
      <ul>
        {changes.map((change, index) => (
          <li key={`${change.field}-${index}`}>
            <strong>{change.field}</strong>
            <span>{displayValue(change.from)}</span>
            <Icon name="arrowRight" />
            <span>{displayValue(change.to)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

export default function StudioLogs() {
  const [data, setData] = useState({ results: [], actions: [], resources: [], count: 0 })
  const [filters, setFilters] = useState({ q: '', action: '', resource: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = {}
      Object.entries(filters).forEach(([key, value]) => {
        if (String(value ?? '').trim()) params[key] = value
      })
      const response = await getJSON(`studio/logs/${queryString(params)}`)
      setData(response ?? { results: [], actions: [], resources: [], count: 0 })
    } catch (requestError) {
      setError(requestError)
    } finally {
      setLoading(false)
    }
  }, [filters.action, filters.q, filters.resource])

  useEffect(() => {
    const timeout = window.setTimeout(load, 160)
    return () => window.clearTimeout(timeout)
  }, [load])

  const logs = normaliseList(data.results)
  const actions = normaliseList(data.actions)
  const resources = normaliseList(data.resources)

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow="Workspace"
        title="Studio logs"
        description="A dated audit trail of studio activity, including record changes, publishing decisions and sign-ins."
        icon="history"
        actions={
          <button className="studio-btn studio-btn--secondary studio-btn--sm" type="button" onClick={load}>
            <Icon name="history" /> Refresh
          </button>
        }
      />

      <div className="studio-notice studio-notice--soft">
        <span className="studio-notice__icon"><Icon name="shield" /></span>
        <div>
          <strong>Read-only audit trail</strong>
          <p>Entries are created automatically by studio actions and cannot be edited or deleted here.</p>
        </div>
      </div>

      <section className="studio-card studio-card--flush" aria-labelledby="studio-logs-title">
        <div className="studio-card__header">
          <h2 id="studio-logs-title"><Icon name="history" /> Activity</h2>
          <span className="studio-log__count">{displayValue(data.count)} total</span>
        </div>

        <div className="studio-toolbar">
          <label className="studio-search">
            <Icon name="search" />
            <span className="studio-sr-only">Search logs</span>
            <input
              type="search"
              value={filters.q}
              onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
              placeholder="Search actions, records or users…"
            />
          </label>
          <label className="studio-filter">
            <span><Icon name="history" /> Action</span>
            <select value={filters.action} onChange={(event) => setFilters((current) => ({ ...current, action: event.target.value }))}>
              <option value="">All actions</option>
              {actions.map((action) => (
                <option key={action.value} value={action.value}>{action.label}</option>
              ))}
            </select>
          </label>
          <label className="studio-filter">
            <span><Icon name="grid" /> Resource</span>
            <select value={filters.resource} onChange={(event) => setFilters((current) => ({ ...current, resource: event.target.value }))}>
              <option value="">All resources</option>
              {resources.map((resource) => (
                <option key={resource.value} value={resource.value}>{resource.label}</option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <StudioLoading label="Loading studio logs…" />
        ) : error ? (
          <StudioError message={error.message} onRetry={load} />
        ) : logs.length === 0 ? (
          <StudioEmpty title="No matching logs" message="Studio actions will appear here as they happen." />
        ) : (
          <div className="studio-table-wrap">
            <table className="studio-table studio-table--logs">
              <thead>
                <tr>
                  <th><Icon name="clock" /> When</th>
                  <th><Icon name="user" /> User</th>
                  <th><Icon name="history" /> Action</th>
                  <th><Icon name="grid" /> Resource</th>
                  <th><Icon name="document" /> Record</th>
                  <th><Icon name="list" /> Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => {
                  const recordTo = log.resourceKey && log.recordId
                    ? `${resourcePath({ key: log.resourceKey })}/${log.recordId}`
                    : ''
                  return (
                    <tr key={log.id}>
                      <td>{formatStudioDateTime(log.created_at)}</td>
                      <td>
                        <span className="studio-log__user"><Icon name="user" /> {log.user || 'System'}</span>
                      </td>
                      <td>
                        <StudioChip value={log.action} label={log.actionLabel} icon={studioActionIcon(log.action)} />
                      </td>
                      <td>
                        <span className="studio-log__resource">
                          <Icon name={studioResourceIcon(log.resourceKey)} /> {log.resource || 'Studio'}
                        </span>
                      </td>
                      <td>
                        {recordTo ? (
                          <Link className="studio-table__primary" to={recordTo}>
                            {log.recordLabel || `Record #${log.recordId}`}
                          </Link>
                        ) : (
                          <span>{log.recordLabel || '—'}</span>
                        )}
                      </td>
                      <td>
                        <div className="studio-log__summary">{log.summary}</div>
                        <ChangeList changes={log.changes} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
