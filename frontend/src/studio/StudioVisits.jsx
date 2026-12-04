import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { deleteJSON, getJSON, patchJSON, postForm, postJSON } from '../api'
import Icon from '../components/Icon'
import StudioChip from './StudioChip'
import StudioConfirm from './StudioConfirm'
import StudioOverride from './StudioOverride'
import { StudioEmpty, StudioError, StudioLoading, StudioPageHeader } from './StudioState'
import { normaliseList, previewStatus, recordPath } from './studioHelpers'
import { findResource, resourceApiPath } from './studioManifest'

function visitName(visit) {
  return visit?.home_name || visit?.slug || `Visit ${visit?.id ?? ''}`.trim()
}

function visitToneLabel(visit) {
  const published = String(visit?.status || '').toLowerCase() === 'published'
  if (published && visit?.safeguarding_approved && visit?.consent_confirmed) {
    return { label: 'Published', tone: 'positive', icon: 'check' }
  }
  if (published) {
    return { label: 'Checks pending', tone: 'pending', icon: 'clock' }
  }
  const status = String(visit?.status || '').toLowerCase()
  return {
    label: previewStatus(visit).status || 'Draft',
    tone: status === 'archived' ? 'archived' : 'draft',
    icon: status === 'archived' ? 'grid' : 'edit',
  }
}

function visitFeatureInfo(visit) {
  if (visit?.is_featured) {
    return { label: 'Featured', tone: 'progress', icon: 'heart' }
  }
  return { label: '', tone: 'neutral', icon: null }
}

function formatVisitDate(value) {
  if (!value) return 'Date not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('en-KE', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
}

function visitState(visit) {
  const published = String(visit?.status || '').toLowerCase() === 'published'
  if (published && visit?.safeguarding_approved && visit?.consent_confirmed) {
    return { label: 'Published', tone: 'positive', icon: 'check' }
  }
  if (published) {
    return { label: 'Checks pending', tone: 'pending', icon: 'clock' }
  }
  const status = String(visit?.status || '').toLowerCase()
  return {
    label: previewStatus(visit).status || 'Draft',
    tone: status === 'archived' ? 'archived' : 'draft',
    icon: status === 'archived' ? 'grid' : 'edit',
  }
}

function groupVisits(visits) {
  const groups = new Map()
  visits.forEach((visit) => {
    const area = String(visit?.area || 'Uncategorised').trim() || 'Uncategorised'
    if (!groups.has(area)) groups.set(area, [])
    groups.get(area).push(visit)
  })
  return [...groups.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([area, records]) => ({
      area,
      records: records.sort((first, second) => {
        const firstDate = first?.visited_on || ''
        const secondDate = second?.visited_on || ''
        return secondDate.localeCompare(firstDate)
      }),
    }))
}

function photoDetails(visit) {
  const home = visitName(visit)
  return {
    home,
    title: `${home} visit photo`,
    alt: `${home} visit photo`,
  }
}

export default function StudioVisits() {
  const { manifest, loading: manifestLoading, error: manifestError, refresh: refreshManifest } = useOutletContext()
  const resource = findResource(manifest, 'home-visits')
  const apiPath = resourceApiPath(resource ?? 'home-visits')
  const canCreate = resource?.allowedMethods?.includes('POST')
  const canEdit = resource?.allowedMethods?.includes('PUT') || resource?.allowedMethods?.includes('PATCH')
  const canDelete = resource?.allowedMethods?.includes('DELETE')
  const canOverride = Boolean(manifest?.canOverride)
  const mediaResource = findResource(manifest, 'media-assets')
  const canUploadPhoto = canOverride && Boolean(mediaResource?.allowedMethods?.includes('POST'))

  const [visits, setVisits] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [collapsedAreas, setCollapsedAreas] = useState(() => new Set())
  const [busyId, setBusyId] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [overrideRequest, setOverrideRequest] = useState(null)
  const [notice, setNotice] = useState('')
  const [photoTarget, setPhotoTarget] = useState(null)
  const [photoBusyId, setPhotoBusyId] = useState(null)
  const [photoError, setPhotoError] = useState('')
  const photoInputRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getJSON(apiPath)
      setVisits(normaliseList(data))
    } catch (requestError) {
      setError(requestError)
    } finally {
      setLoading(false)
    }
  }, [apiPath])

  useEffect(() => { load() }, [load])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return visits
    return visits.filter((visit) => (
      [visit?.home_name, visit?.area, visit?.summary, visit?.support_focus]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    ))
  }, [visits, search])

  const groups = useMemo(() => groupVisits(filtered), [filtered])
  const publishedCount = visits.filter((visit) => visitToneLabel(visit).tone === 'positive').length

  const runBulk = async (visit, action) => {
    setBusyId(visit.id)
    setError(null)
    setNotice('')
    try {
      const result = await postJSON('studio/bulk/', {
        resource: 'home-visits',
        ids: [visit.id],
        action,
      })
      setNotice(`${result?.updated ?? 1} visit updated.`)
      await load()
    } catch (requestError) {
      if (requestError?.data?.override) {
        setOverrideRequest(requestError.data.override)
      } else {
        setError(requestError)
      }
    } finally {
      setBusyId(null)
    }
  }

  const applyPhotoToVisit = async (assetId, visit, details) => {
    const assetEndpoint = `studio/media-assets/${encodeURIComponent(assetId)}/`
    let asset = await getJSON(assetEndpoint)
    if (!asset.safeguarding_approved) {
      try {
        await patchJSON(assetEndpoint, { safeguarding_approved: true })
      } catch (requestError) {
        if (requestError?.data?.override) {
          setOverrideRequest({ ...requestError.data.override, assetId, visitId: visit.id, photo: details })
          return 'override'
        }
        throw requestError
      }
      asset = await getJSON(assetEndpoint)
    }
    if (String(asset.status || '').toLowerCase() !== 'published') {
      try {
        await patchJSON(assetEndpoint, { status: 'published' })
      } catch (requestError) {
        if (requestError?.data?.override) {
          setOverrideRequest({ ...requestError.data.override, assetId, visitId: visit.id, photo: details })
          return 'override'
        }
        throw requestError
      }
      asset = await getJSON(assetEndpoint)
    }
    const src = asset.file_url || ''
    if (!src) throw new Error('The uploaded photo does not have a public URL yet.')
    await patchJSON(`${apiPath}${encodeURIComponent(visit.id)}/`, {
      image_url: src,
      image_alt: details.alt,
    })
    return 'attached'
  }

  const handlePhotoUpload = async (file) => {
    const visit = photoTarget
    if (!file || !visit?.id) return
    const details = photoDetails(visit)
    setPhotoBusyId(visit.id)
    setPhotoError('')
    setNotice('')
    try {
      const formData = new FormData()
      formData.append('title', details.title)
      formData.append('file', file)
      formData.append('alt_text', details.alt)
      formData.append('notes', 'Uploaded from the visit manager.')
      formData.append('safeguarding_confirmed', 'true')
      const created = await postForm('studio/upload/', formData)
      if (!created?.id) throw new Error('The upload did not return a media record.')
      const outcome = await applyPhotoToVisit(created.id, visit, details)
      if (outcome === 'attached') {
        setNotice(`Photo added to ${visitName(visit)}.`)
        await load()
      }
    } catch (requestError) {
      setPhotoError(requestError?.message || 'We could not upload this photo. Please try again.')
    } finally {
      setPhotoBusyId(null)
      setPhotoTarget(null)
    }
  }

  const handleOverride = async (reason) => {
    if (!overrideRequest) return
    const pending = overrideRequest
    setBusyId('override')
    setError(null)
    try {
      const result = await postJSON('studio/override/', {
        resource: pending.resource,
        ids: pending.ids,
        action: pending.action,
        reason,
      })
      if (pending.assetId && pending.visitId && pending.photo) {
        const outcome = await applyPhotoToVisit(
          pending.assetId,
          { id: pending.visitId, home_name: pending.photo.home },
          pending.photo,
        )
        if (outcome === 'override') return
        setNotice(`Photo added to ${pending.photo.home} with an administrator override.`)
        setOverrideRequest(null)
        await load()
      } else {
        setNotice(`${result?.updated ?? pending.ids.length} visit updated with an administrator override.`)
        setOverrideRequest(null)
        await load()
      }
    } catch (requestError) {
      setError(requestError)
      setOverrideRequest(null)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async () => {
    const visit = confirm?.visit
    if (!visit?.id) return
    setBusyId(visit.id)
    setError(null)
    try {
      await deleteJSON(`${apiPath}${encodeURIComponent(visit.id)}/`)
      setNotice(`“${visitName(visit)}” was deleted.`)
      setConfirm(null)
      await load()
    } catch (requestError) {
      setError(requestError)
      setConfirm(null)
    } finally {
      setBusyId(null)
    }
  }

  if (manifestLoading) return <StudioLoading label="Loading studio manifest…" />
  if (manifestError) return <StudioError message={manifestError.message} onRetry={refreshManifest} />
  if (!resource) return <StudioError message="Home visits are not available in the studio manifest." />

  return (
    <div className="studio-page studio-visits">
      <StudioPageHeader
        eyebrow="Homes we have visited"
        title="Visit stories"
        description="Add a home, write the visit story and attach a photo. Everything here appears on the public visits section once approved."
        icon="home"
        actions={
          <>
            {canCreate && (
              <Link className="studio-btn studio-btn--primary studio-btn--sm" to={recordPath(resource)}>
                <Icon name="plus" /> Add visit
              </Link>
            )}
            <Link className="studio-btn studio-btn--secondary studio-btn--sm" to="/studio/upload">
              <Icon name="upload" /> Upload photos
            </Link>
          </>
        }
      />

      <div className="studio-notice studio-notice--soft">
        <span className="studio-notice__icon"><Icon name="shield" /></span>
        <div>
          <strong>Photos are checked before they go public</strong>
          <p>
            A visit appears on the website when it is published, safeguarding approved and the home has
            confirmed consent. Administrators can override a missing check with a written reason, which is
            saved in the activity log.
          </p>
        </div>
      </div>

      {notice && <div className="studio-alert studio-alert--success" role="status">{notice}</div>}
      {photoError && <div className="studio-alert studio-alert--error" role="alert">{photoError}</div>}
      {error && <StudioError message={error.message} onRetry={load} />}

      {canUploadPhoto && (
        <input
          ref={photoInputRef}
          className="studio-sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null
            event.target.value = ''
            handlePhotoUpload(file)
          }}
        />
      )}

      <div className="studio-visits__toolbar">
        <label className="studio-search">
          <span className="studio-sr-only">Search visits</span>
          <Icon name="search" />
          <input
            type="search"
            value={search}
            placeholder="Search by home, area or story…"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="studio-visits__summary" aria-live="polite">
          <span><strong>{visits.length}</strong> visits</span>
          <span><strong>{groups.length}</strong> areas</span>
          <span><strong>{publishedCount}</strong> live</span>
        </div>
        <div className="studio-visits__view-controls">
          <button
            className="studio-btn studio-btn--ghost studio-btn--sm"
            type="button"
            onClick={() => setCollapsedAreas(new Set(groups.map((group) => group.area)))}
            disabled={!groups.length}
            title="Collapse all areas"
          >
            <Icon name="collapse" /> Collapse all
          </button>
          <button
            className="studio-btn studio-btn--ghost studio-btn--sm"
            type="button"
            onClick={() => setCollapsedAreas(new Set())}
            disabled={!groups.length}
            title="Expand all areas"
          >
            <Icon name="expand" /> Expand all
          </button>
        </div>
      </div>

      {loading ? (
        <StudioLoading label="Loading visits…" />
      ) : groups.length === 0 ? (
        <StudioEmpty
          title={visits.length ? 'No visits match your search' : 'No visits yet'}
          message={visits.length
            ? 'Try another home name or area.'
            : 'Add the first home you visited, or upload the photos you want to use.'}
        />
      ) : (
        <div className="studio-visits__groups">
          {groups.map((group) => {
            const collapsed = collapsedAreas.has(group.area)
            const panelId = `studio-visits-area-${group.area.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`
            const areaTone = visitToneLabel(group.records[0] || {})
            return (
              <section className={`studio-visits__group${collapsed ? ' is-collapsed' : ''}`} key={group.area}>
                <button
                  className="studio-visits__area"
                  type="button"
                  aria-expanded={!collapsed}
                  aria-controls={panelId}
                  onClick={() => toggleArea(group.area)}
                  style={{
                    background: collapsed ? 'var(--studio-panel-2)' : 'var(--studio-panel)',
                    color: collapsed ? 'var(--studio-muted)' : 'var(--studio-ink)',
                  }}
                >
                  <span className="studio-visits__area-mark" aria-hidden="true"><Icon name="home" /></span>
                  <span className="studio-visits__area-copy">
                    <strong>{group.area}</strong>
                    <small>{group.records.length} {group.records.length === 1 ? 'visit' : 'visits'}</small>
                  </span>
                  <Icon name="chevronDown" className={`studio-visits__chevron${collapsed ? ' is-collapsed' : ''}`} style={{ color: collapsed ? 'var(--studio-muted)' : 'var(--studio-primary)' }}/>
                </button>
                <div className="studio-visits__list" id={panelId} hidden={collapsed}>
                  {group.records.map((visit) => {
                    const state = visitToneLabel(visit)
                    const isLive = state.tone === 'positive'
                    const working = busyId === visit.id
                    return (
                      <article className="studio-visit-card" key={visit.id}>
                        <div className="studio-visit-card__media">
                          {visit.image_url ? (
                            <img src={visit.image_url} alt={visit.image_alt || ''} loading="lazy" />
                          ) : (
                            <span className="studio-visit-card__placeholder"><Icon name="image" /></span>
                          )}
                        </div>
                        <div className="studio-visit-card__body">
                          <div className="studio-visit-card__top">
                            <div>
                              <h3>{visitName(visit)}</h3>
                              <p>{formatVisitDate(visit.visited_on)}{visit.support_focus ? ` · ${visit.support_focus}` : ''}</p>
                            </div>
                            <StudioChip label={state.label} tone={state.tone} icon={state.icon} />
                            {visitFeatureInfo(visit).label && (
                              <StudioChip
                                label={visitFeatureInfo(visit).label}
                                tone={visitFeatureInfo(visit).tone}
                                icon={visitFeatureInfo(visit).icon}
                              />
                            )}
                          </div>
                          {visit.summary && <p className="studio-visit-card__summary">{visit.summary}</p>}
                          <div className="studio-visit-card__chips">
                            <StudioChip
                              label={visit.safeguarding_approved ? 'Safeguarding approved' : 'Safeguarding review'}
                              tone={visit.safeguarding_approved ? 'positive' : 'pending'}
                              icon="shield"
                            />
                            <StudioChip
                              label={visit.consent_confirmed ? 'Consent confirmed' : 'Consent needed'}
                              tone={visit.consent_confirmed ? 'positive' : 'pending'}
                              icon="link"
                            />
                            {visitFeatureInfo(visit).label && <StudioChip label={visitFeatureInfo(visit).label} tone={visitFeatureInfo(visit).tone} icon={visitFeatureInfo(visit).icon} />}
                          </div>
                          <div className="studio-visit-card__actions">
                            {canUploadPhoto && (
                              <button
                                className="studio-btn studio-btn--secondary studio-btn--sm"
                                type="button"
                                onClick={() => {
                                  setPhotoTarget(visit)
                                  setPhotoError('')
                                  photoInputRef.current?.click()
                                }}
                                disabled={photoBusyId === visit.id}
                              >
                                <Icon name="image" />
                                {photoBusyId === visit.id
                                  ? 'Adding photo…'
                                  : visit.image_url ? 'Replace photo' : 'Add photo'}
                              </button>
                            )}
                            {canEdit && (
                              <Link className="studio-btn studio-btn--secondary studio-btn--sm" to={recordPath(resource, visit.id)}>
                                <Icon name="edit" /> Edit
                              </Link>
                            )}
                            {isLive ? (
                              <Link className="studio-btn studio-btn--ghost studio-btn--sm" to={`/homes-we-visit/${encodeURIComponent(visit.slug)}`} target="_blank" rel="noreferrer">
                                <Icon name="external" /> View page
                              </Link>
                            ) : (
                              <button
                                className="studio-btn studio-btn--primary studio-btn--sm"
                                type="button"
                                onClick={() => runBulk(visit, 'publish')}
                                disabled={working || busyId === 'override'}
                              >
                                <Icon name={canOverride ? 'shield' : 'check'} />
                                {working ? 'Publishing…' : canOverride ? 'Publish or override' : 'Publish'}
                              </button>
                            )}
                            {canDelete && (
                              <button
                                className="studio-btn studio-btn--ghost studio-btn--sm studio-visit-card__delete"
                                type="button"
                                onClick={() => setConfirm({ visit })}
                                disabled={working}
                              >
                                <Icon name="trash" /> Delete
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <StudioConfirm
        open={Boolean(confirm)}
        title={`Delete “${confirm ? visitName(confirm.visit) : 'this visit'}”?`}
        description="The visit story will be removed from the Studio and the public website. This cannot be undone."
        confirmLabel="Delete visit"
        tone="danger"
        busy={Boolean(busyId)}
        onCancel={() => { if (!busyId) setConfirm(null) }}
        onConfirm={handleDelete}
      />

      <StudioOverride
        request={overrideRequest}
        resourceLabel="home visit"
        busy={busyId === 'override'}
        onCancel={() => { if (busyId !== 'override') setOverrideRequest(null) }}
        onConfirm={handleOverride}
      />
    </div>
  )
}
