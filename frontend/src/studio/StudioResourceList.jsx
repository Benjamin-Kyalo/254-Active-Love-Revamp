import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { deleteJSON, getJSON, postJSON, queryString } from '../api'
import Icon, { iconForCategory } from '../components/Icon'
import StudioChip from './StudioChip'
import StudioConfirm from './StudioConfirm'
import StudioOverride from './StudioOverride'
import { StudioEmpty, StudioError, StudioLoading, StudioPageHeader } from './StudioState'
import {
  chipTone,
  displayValue,
  humanLabel,
  isCategoryField,
  isSafeguardingField,
  isStatusField,
  normaliseFilters,
  normaliseList,
  recordPath,
  recordTitle,
  statusIcon,
  studioFieldIcon,
  studioResourceIcon,
} from './studioHelpers'
import { findResource, resourceApiPath } from './studioManifest'

const BULK_ACTIONS = [
  'publish', 'draft', 'archive', 'approve_safeguarding', 'activate', 'deactivate',
  'in_progress', 'resolved', 'spam',
]

function rowId(row) {
  const value = row?.id ?? row?.pk
  return value === null || value === undefined || value === '' ? '' : String(value)
}

function apiId(id) {
  const numeric = Number(id)
  return Number.isNaN(numeric) ? id : numeric
}

function actionName(action) {
  if (typeof action === 'string') return action
  return String(action?.name ?? action?.key ?? action?.action ?? action?.value ?? '')
}

function bulkCopy(action, count) {
  const records = `${count} selected ${count === 1 ? 'record' : 'records'}`
  const copy = {
    publish: {
      title: `Publish ${records}?`,
      description: 'Published records become visible on the public website. Safeguarding approval and consent must already be in place.',
      confirmLabel: 'Publish',
      tone: 'positive',
    },
    draft: {
      title: `Move ${records} to draft?`,
      description: 'Draft records are hidden from the public website until they are reviewed and published again.',
      confirmLabel: 'Move to draft',
      tone: 'neutral',
    },
    archive: {
      title: `Archive ${records}?`,
      description: 'Archived records leave the active lists but stay available if you need to restore them later.',
      confirmLabel: 'Archive',
      tone: 'neutral',
    },
    approve_safeguarding: {
      title: `Approve safeguarding for ${records}?`,
      description: 'Only approve records you have reviewed. This decision is logged and can be reversed by an administrator.',
      confirmLabel: 'Approve safeguarding',
      tone: 'positive',
    },
    activate: {
      title: `Activate ${records}?`,
      description: 'Active records are available to the public website where the content is published.',
      confirmLabel: 'Activate',
      tone: 'positive',
    },
    deactivate: {
      title: `Deactivate ${records}?`,
      description: 'Inactive records are hidden from the public website but stay in the studio.',
      confirmLabel: 'Deactivate',
      tone: 'neutral',
    },
    in_progress: {
      title: `Mark ${records} as in progress?`,
      description: 'Use this to show that someone is handling these submissions.',
      confirmLabel: 'Mark in progress',
      tone: 'neutral',
    },
    resolved: {
      title: `Mark ${records} as resolved?`,
      description: 'Resolved submissions stay on record and can still be reopened later.',
      confirmLabel: 'Mark resolved',
      tone: 'positive',
    },
    spam: {
      title: `Mark ${records} as spam?`,
      description: 'Spam submissions are kept out of the active queue. Make sure they are not genuine messages before you continue.',
      confirmLabel: 'Mark as spam',
      tone: 'danger',
    },
  }
  return copy[action] ?? {
    title: `Update ${records}?`,
    description: 'This change will be applied to every selected record.',
    confirmLabel: humanLabel(action),
    tone: 'neutral',
  }
}

export default function StudioResourceList() {
  const { resource: resourceKey } = useParams()
  const { manifest, loading: manifestLoading, error: manifestError, refresh: refreshManifest } = useOutletContext()
  const navigate = useNavigate()
  const resource = findResource(manifest, resourceKey)
  const apiPath = resourceApiPath(resource ?? resourceKey)

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [filterValues, setFilterValues] = useState({})
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState([])
  const [bulkAction, setBulkAction] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [overrideRequest, setOverrideRequest] = useState(null)

  const fields = useMemo(() => (Array.isArray(resource?.fields) ? resource.fields : []), [resource])
  const filters = useMemo(() => normaliseFilters(resource?.filters), [resource])
  const filtersKey = JSON.stringify(resource?.filters ?? [])
  const allowedMethods = resource?.allowedMethods ?? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  const canCreate = allowedMethods.includes('POST')
  const canEdit = allowedMethods.includes('PUT') || allowedMethods.includes('PATCH')
  const canDelete = allowedMethods.includes('DELETE')
  const isMediaLibrary = resourceKey === 'media-assets'

  useEffect(() => {
    setSearchInput('')
    setSearch('')
    setFilterValues({})
    setSelected([])
    setNotice('')
  }, [resourceKey])

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const activeFilters = useMemo(() => filterValues, [JSON.stringify(filterValues)])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const query = queryString({ search, ...activeFilters })
      const data = await getJSON(`${apiPath}${query}`)
      setRows(normaliseList(data))
      setSelected([])
    } catch (requestError) {
      setError(requestError)
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [apiPath, search, activeFilters])

  useEffect(() => {
    load()
  }, [load])

  const fieldByName = useMemo(
    () => Object.fromEntries(fields.map((field) => [field?.name, field])),
    [fields],
  )

  const columns = useMemo(() => {
    const names = Array.isArray(resource?.listFields) && resource.listFields.length
      ? resource.listFields
      : fields.filter((field) => field?.type !== 'file').slice(0, 6).map((field) => field?.name)
    return names.flatMap((item) => {
      const name = typeof item === 'string' ? item : item?.name
      if (!name) return []
      const field = fieldByName[name] ?? (typeof item === 'object' ? item : null)
      return [{ name, label: field?.label ?? humanLabel(name), field }]
    })
  }, [resource, fields, fieldByName])

  const filterOptions = useMemo(() => filters.map((filter) => {
    if (filter.choices.length) return filter
    const values = [...new Set(
      rows
        .map((row) => row?.[filter.name])
        .filter((value) => value !== null && value !== undefined && value !== '')
        .slice(0, 50),
    )]
    return {
      ...filter,
      choices: values.map((value) => ({ value: String(value), label: displayValue(value) })),
    }
  }), [filters, filtersKey, rows])

  const bulkActions = useMemo(() => {
    const raw = Array.isArray(resource?.actions) ? resource.actions : BULK_ACTIONS
    return raw
      .map(actionName)
      .filter((name) => BULK_ACTIONS.includes(name))
      // Media files are unpublished one at a time so their stored file is
      // never removed by accident. Approval and publishing can be bulk.
      .filter((name) => !isMediaLibrary || ['approve_safeguarding', 'publish'].includes(name))
      .filter((name, index, all) => all.indexOf(name) === index)
  }, [resource, isMediaLibrary])

  useEffect(() => {
    if (bulkAction && !bulkActions.includes(bulkAction)) setBulkAction('')
  }, [bulkAction, bulkActions])

  const allSelected = rows.length > 0 && rows.every((row) => selected.includes(rowId(row)))

  const toggleRow = (id) => {
    if (!id) return
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  const toggleAll = () => {
    setSelected(allSelected ? [] : rows.map(rowId).filter(Boolean))
  }

  const selectedRows = rows.filter((row) => selected.includes(rowId(row)))

  const requestDelete = (row) => {
    if (!rowId(row)) return
    setConfirm({ type: 'delete', row })
  }

  const requestBulk = () => {
    if (!bulkAction || !selected.length) return
    setConfirm({ type: 'bulk', action: bulkAction, count: selected.length })
  }

  const handleDelete = async () => {
    const row = confirm?.type === 'delete' ? confirm.row : null
    const id = rowId(row)
    if (!id) return
    setBusy(true)
    setError(null)
    try {
      const result = await deleteJSON(`${apiPath}${encodeURIComponent(id)}/`)
      setNotice(result?.detail || 'Record deleted.')
      setConfirm(null)
      await load()
    } catch (requestError) {
      setError(requestError)
      setConfirm(null)
    } finally {
      setBusy(false)
    }
  }

  const handleBulk = async () => {
    const action = confirm?.type === 'bulk' ? confirm.action : ''
    if (!action || !selected.length) return
    setBusy(true)
    setError(null)
    try {
      const result = await postJSON('studio/bulk/', {
        resource: resourceKey,
        ids: selected.map(apiId),
        action,
      })
      setNotice(`${result?.updated ?? selected.length} record(s) updated.`)
      setBulkAction('')
      setConfirm(null)
      await load()
    } catch (requestError) {
      if (requestError?.data?.override) {
        setOverrideRequest(requestError.data.override)
        setConfirm(null)
      } else {
        setError(requestError)
        setConfirm(null)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleOverride = async (reason) => {
    if (!overrideRequest) return
    setBusy(true)
    setError(null)
    try {
      const result = await postJSON('studio/override/', {
        resource: overrideRequest.resource,
        ids: overrideRequest.ids,
        action: overrideRequest.action,
        reason,
      })
      setNotice(`${result?.updated ?? overrideRequest.ids.length} record(s) updated with an administrator override.`)
      setBulkAction('')
      setSelected([])
      setOverrideRequest(null)
      await load()
    } catch (requestError) {
      setError(requestError)
      setOverrideRequest(null)
    } finally {
      setBusy(false)
    }
  }

  const confirmCopy = confirm?.type === 'bulk'
    ? bulkCopy(confirm.action, confirm.count)
    : {
        title: confirm?.type === 'delete' ? `Delete “${recordTitle(confirm.row)}”?` : 'Confirm action',
        description: 'This permanently deletes the record and cannot be undone.',
        confirmLabel: 'Delete record',
        tone: 'danger',
      }

  if (manifestLoading) return <StudioLoading label="Loading studio manifest…" />
  if (manifestError) return <StudioError message={manifestError.message} onRetry={refreshManifest} />
  if (!resource) {
    return <StudioError message={`“${resourceKey}” is not available in the studio manifest.`} />
  }

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow={resource.group ? humanLabel(resource.group) : 'Resource'}
        title={resource.label || humanLabel(resource.key)}
        description={isMediaLibrary
          ? 'Upload images and documents from this computer, then approve and publish them for the website.'
          : `Review and manage ${String(resource.label || resource.key).toLowerCase()} records.`}
        icon={studioResourceIcon(resource.key)}
        actions={isMediaLibrary ? (
          <Link className="studio-btn studio-btn--primary" to="/studio/upload">
            <Icon name="upload" /> Upload media
          </Link>
        ) : canCreate ? (
          <Link className="studio-btn studio-btn--primary" to={recordPath(resource, '')}>
            <Icon name="plus" /> Add new
          </Link>
        ) : null}
      />

      {notice && <div className="studio-alert studio-alert--success" role="status">{notice}</div>}
      {error && <StudioError message={error.message} onRetry={load} />}

      <section className="studio-card studio-card--flush" aria-label={`${resource.label || resource.key} records`}>
        <div className="studio-toolbar">
          <label className="studio-search">
            <span className="studio-sr-only">Search records</span>
            <Icon name="search" />
            <input
              type="search"
              value={searchInput}
              placeholder="Search records…"
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </label>

          {filterOptions.map((filter) => (
            <label className="studio-filter" key={filter.name}>
              <span><Icon name={studioFieldIcon({ name: filter.name, label: filter.label }, 'filter')} /> {filter.label}</span>
              <select
                value={filterValues[filter.name] ?? ''}
                onChange={(event) => setFilterValues((current) => ({ ...current, [filter.name]: event.target.value }))}
              >
                <option value="">All</option>
                {filter.choices.map((choice) => (
                  <option key={choice.value} value={choice.value}>{choice.label}</option>
                ))}
              </select>
            </label>
          ))}

          {(searchInput || Object.values(filterValues).some(Boolean)) && (
            <button
              className="studio-btn studio-btn--ghost studio-btn--sm"
              type="button"
              onClick={() => { setSearchInput(''); setSearch(''); setFilterValues({}) }}
            >
              <Icon name="close" /> Clear filters
            </button>
          )}
        </div>

        {bulkActions.length > 0 && (
          <div className="studio-bulkbar">
            <label className="studio-bulkbar__select">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                disabled={!rows.length}
                aria-label="Select all records"
              />
              <span><Icon name="list" /> {selected.length ? `${selected.length} selected` : 'Select all'}</span>
            </label>
            <div className="studio-bulkbar__actions">
              <select
                value={bulkAction}
                onChange={(event) => setBulkAction(event.target.value)}
                aria-label="Bulk action"
                disabled={!selected.length || busy}
              >
                <option value="">Choose action…</option>
                {bulkActions.map((name) => <option key={name} value={name}>{humanLabel(name)}</option>)}
              </select>
              <button
                className="studio-btn studio-btn--secondary studio-btn--sm"
                type="button"
                onClick={requestBulk}
                disabled={!selected.length || !bulkAction || busy}
              >
                <Icon name="check" /> Apply
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <StudioLoading label="Loading records…" />
        ) : rows.length === 0 ? (
          <div className="studio-card__body">
            <StudioEmpty
              title={isMediaLibrary ? 'No media here yet' : 'No records found'}
              message={isMediaLibrary
                ? 'Upload an image or document from this computer to get started.'
                : 'Try a different search or filter, or add a new record.'}
            />
            {isMediaLibrary && (
              <div className="studio-empty__actions">
                <Link className="studio-btn studio-btn--primary studio-btn--sm" to="/studio/upload">
                  <Icon name="upload" /> Upload media
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="studio-table-wrap">
            <table className="studio-table">
              <thead>
                <tr>
                  <th scope="col" className="studio-table__check"><span className="studio-sr-only">Select</span></th>
                  {columns.map((column) => (
                    <th scope="col" key={column.name}>
                      <Icon name={studioFieldIcon(column.field, 'list')} /> {column.label}
                    </th>
                  ))}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const id = rowId(row)
                  const path = recordPath(resource, id)
                  const rowStatus = String(row?.status ?? '').toLowerCase()
                  const rowTone = rowStatus ? chipTone(rowStatus) : ''
                  return (
                    <tr
                      key={id || `${recordTitle(row)}-${index}`}
                      className={rowTone ? `studio-table__row studio-table__row--${rowTone}` : 'studio-table__row'}
                      tabIndex={0}
                      onClick={(event) => {
                        if (event.target.closest('a, button, input, select')) return
                        if (path) navigate(path)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.target.closest('a, button, input, select')) navigate(path)
                      }}
                    >
                      <td className="studio-table__check" onClick={(event) => event.stopPropagation()}>
                        {bulkActions.length > 0 && (
                          <input
                            type="checkbox"
                            checked={selected.includes(id)}
                            onChange={() => toggleRow(id)}
                            disabled={!id}
                            aria-label={`Select ${recordTitle(row)}`}
                          />
                        )}
                      </td>
                      {columns.map((column, columnIndex) => {
                        const value = row?.[column.name]
                        const hasValue = value !== null && value !== undefined && value !== ''
                        const chip = column.field && (isStatusField(column.field) || isSafeguardingField(column.field))
                        const category = column.field && isCategoryField(column.field)
                        let content = displayValue(value, column.field)
                        if (chip && hasValue) {
                          content = (
                            <StudioChip
                              value={value}
                              label={displayValue(value, column.field)}
                              icon={isSafeguardingField(column.field) ? 'shield' : statusIcon(value)}
                            />
                          )
                        } else if (category && hasValue) {
                          content = <StudioChip value={value} label={displayValue(value, column.field)} tone="neutral" icon={iconForCategory(value)} />
                        }
                        return (
                          <td key={column.name}>
                            {columnIndex === 0 && id ? (
                              <Link className="studio-table__primary" to={path} onClick={(event) => event.stopPropagation()}>
                                <Icon name={studioResourceIcon(resource.key)} /> {content}
                              </Link>
                            ) : content}
                          </td>
                        )
                      })}
                      <td className="studio-table__actions" onClick={(event) => event.stopPropagation()}>
                        {id && canEdit && (
                          <Link className="studio-btn studio-btn--ghost studio-btn--sm" to={path}>
                            <Icon name="edit" /> {resource.actions?.includes('approve_safeguarding') && !resource.actions?.some((action) => ['publish', 'draft', 'archive'].includes(action)) ? 'Review' : 'Edit'}
                          </Link>
                        )}
                        {canDelete && (
                          <button
                            className="studio-btn studio-btn--danger studio-btn--sm"
                            type="button"
                            onClick={() => requestDelete(row)}
                            disabled={busy || !id}
                          >
                            <Icon name="trash" /> Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <StudioConfirm
        open={Boolean(confirm)}
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={confirmCopy.confirmLabel}
        tone={confirmCopy.tone}
        busy={busy}
        onCancel={() => { if (!busy) setConfirm(null) }}
        onConfirm={confirm?.type === 'bulk' ? handleBulk : handleDelete}
        details={confirm?.type === 'bulk' && selectedRows.length > 0 ? (
          <ul className="studio-confirm__list">
            {selectedRows.slice(0, 5).map((row) => (
              <li key={rowId(row) || recordTitle(row)}>{recordTitle(row)}</li>
            ))}
            {selectedRows.length > 5 && <li>and {selectedRows.length - 5} more</li>}
          </ul>
        ) : null}
      />

      <StudioOverride
        request={overrideRequest}
        resourceLabel={(resource?.singularLabel || resource?.label || 'record').toLowerCase()}
        busy={busy}
        onCancel={() => { if (!busy) setOverrideRequest(null) }}
        onConfirm={handleOverride}
      />
    </div>
  )
}
