import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { getJSON, patchForm, patchJSON, postForm, postJSON } from '../api'
import Icon from '../components/Icon'
import StudioField from './StudioField'
import StudioChip from './StudioChip'
import StudioOverride from './StudioOverride'
import StudioPreview from './StudioPreview'
import { StudioEmpty, StudioError, StudioLoading, StudioPageHeader } from './StudioState'
import {
  displayValue,
  humanLabel,
  initialFieldValue,
  isSafeguardingField,
  normaliseChoices,
  normaliseList,
  objectLabel,
  previewStatus,
  recordPath,
  recordTitle,
  resourcePath,
  studioResourceIcon,
} from './studioHelpers'
import { findResource, resourceApiPath } from './studioManifest'

const TEAM_VISIBILITY_FIELDS = ['status', 'is_active', 'safeguarding_approved']

function isUpload(value) {
  if (value === null || value === undefined) return false
  if (typeof File !== 'undefined' && value instanceof File) return true
  return typeof Blob !== 'undefined' && value instanceof Blob
}

function valueFromRecord(field, record) {
  let value = record?.[field?.name]
  if (value === null || value === undefined) return initialFieldValue(field)
  if (field?.type === 'relation' && typeof value === 'object') return String(value.id ?? objectLabel(value))
  if (field?.type === 'file' && typeof value === 'object') return String(value.url ?? value.file ?? '')
  return value
}

function payloadValue(field, value) {
  if (field?.type === 'select' || field?.type === 'relation') {
    return value === '' || value === null || value === undefined ? null : value
  }
  return value
}

function fieldErrors(error) {
  const errors = {}
  if (error?.data && typeof error.data === 'object') {
    Object.entries(error.data).forEach(([key, value]) => {
      if (key === 'detail' || key === 'non_field_errors') return
      errors[key] = Array.isArray(value) ? value.join(' ') : String(value)
    })
  }
  return errors
}

const FORM_GROUP_RULES = [
  { key: 'content', label: 'Story and copy', icon: 'notes', pattern: /(title|name|heading|subtitle|summary|excerpt|story|body|content|quote|attribution|description|bio|message|text)/ },
  { key: 'visit', label: 'Visit details', icon: 'calendar', pattern: /(area|location|date|year|theme|focus|order|position|role|category|tag|type|slug)/ },
  { key: 'media', label: 'Photos and files', icon: 'image', pattern: /(image|photo|logo|avatar|thumbnail|hero|banner|file|media|video|caption|alt_text)/ },
  { key: 'publishing', label: 'Publication and checks', icon: 'shield', pattern: /(status|publish|safeguard|consent|active|featured)/ },
]
const FORM_GROUP_FALLBACK = { key: 'more', label: 'More details', icon: 'list', pattern: /$^/ }
const FORM_GROUP_ORDER = [...FORM_GROUP_RULES, FORM_GROUP_FALLBACK].map((group) => group.key)

function formGroupForField(field) {
  const name = String(field?.name || '').toLowerCase()
  return FORM_GROUP_RULES.find((group) => group.pattern.test(name)) ?? FORM_GROUP_FALLBACK
}

function groupFormFields(fields) {
  const groups = new Map()
  fields.forEach((field) => {
    const rule = formGroupForField(field)
    if (!groups.has(rule.key)) groups.set(rule.key, { ...rule, fields: [] })
    groups.get(rule.key).fields.push(field)
  })
  return [...groups.values()].sort(
    (first, second) => FORM_GROUP_ORDER.indexOf(first.key) - FORM_GROUP_ORDER.indexOf(second.key),
  )
}

function FormSection({ id, group, defaultOpen, hasError, children }) {
  const [open, setOpen] = useState(defaultOpen)

  useEffect(() => {
    if (hasError) setOpen(true)
  }, [hasError])

  return (
    <section className={`studio-form-section${open ? ' is-open' : ''}${hasError ? ' has-error' : ''}`}>
      <h3 className="studio-form-section__heading">
        <button
          className="studio-form-section__toggle"
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="studio-form-section__mark" aria-hidden="true"><Icon name={group.icon} /></span>
          <span className="studio-form-section__label">{group.label}</span>
          <span className="studio-form-section__count">{group.fields.length}</span>
          {hasError && <span className="studio-form-section__flag">Check fields</span>}
          <Icon name="chevronDown" className={`studio-form-section__chevron${open ? '' : ' is-collapsed'}`} />
        </button>
      </h3>
      <div className="studio-form-section__body" id={id} hidden={!open}>
        {children}
      </div>
    </section>
  )
}

export default function StudioRecordForm() {
  const { resource: resourceKey, id: recordId } = useParams()
  const { manifest, loading: manifestLoading, error: manifestError, refresh: refreshManifest } = useOutletContext()
  const navigate = useNavigate()
  const resource = findResource(manifest, resourceKey)
  const apiPath = resourceApiPath(resource ?? resourceKey)
  const isTeamMember = resource?.key === 'team-members'
  const isMediaAsset = resource?.key === 'media-assets'

  const fields = useMemo(() => (Array.isArray(resource?.fields) ? resource.fields : []), [resource])
  const allowedMethods = resource?.allowedMethods ?? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  const canCreate = allowedMethods.includes('POST')
  const canEdit = allowedMethods.includes('PUT') || allowedMethods.includes('PATCH')
  const roles = manifest?.roles ?? []
  const canOverride = Boolean(manifest?.canOverride)
  const safeguardingReviewer = roles.includes('Safeguarding Reviewer') && !roles.includes('Studio Administrator')
  const formFields = useMemo(() => {
    if (!canEdit && recordId) return []
    if (!canCreate && !recordId) return []
    return fields.filter((field) => {
      if (!field || field.read_only) return false
      if (safeguardingReviewer) return field.name === 'safeguarding_approved'
      // Team visibility is handled by the one-click panel instead of three
      // separate fields that must be set in the right order.
      if (isTeamMember && TEAM_VISIBILITY_FIELDS.includes(field.name)) return false
      // Media publication is also a one-click panel; status is not edited
      // directly in the form.
      if (isMediaAsset && field.name === 'status') return false
      return field.name !== 'safeguarding_approved'
    })
  }, [fields, canEdit, canCreate, recordId, safeguardingReviewer, isTeamMember, isMediaAsset])
  const readOnlyFields = useMemo(() => {
    if (recordId && (!canEdit || safeguardingReviewer)) {
      return fields.filter((field) => field && (safeguardingReviewer ? field.name !== 'safeguarding_approved' : true))
    }
    return fields.filter((field) => field && field.read_only)
  }, [fields, canEdit, recordId, safeguardingReviewer])

  const [values, setValues] = useState({})
  const [record, setRecord] = useState(null)
  const [relationOptions, setRelationOptions] = useState({})
  const [relationLoading, setRelationLoading] = useState({})
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [loading, setLoading] = useState(Boolean(recordId))
  const [saving, setSaving] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [visibilityBusy, setVisibilityBusy] = useState(false)
  const [visibilityNotice, setVisibilityNotice] = useState('')
  const [overrideRequest, setOverrideRequest] = useState(null)
  const [overrideBusy, setOverrideBusy] = useState(false)
  const canApproveSafeguarding = Array.isArray(resource?.actions)
    && resource.actions.includes('approve_safeguarding')

  const resetFields = useCallback(() => {
    setValues(Object.fromEntries(formFields.map((field) => [field.name, initialFieldValue(field)])))
    setErrors({})
    setFormError('')
    setRecord(null)
  }, [formFields])

  useEffect(() => {
    resetFields()
  }, [resetFields])

  // Media files are created by the upload page, not by an empty record form.
  useEffect(() => {
    if (isMediaAsset && !recordId) navigate('/studio/upload', { replace: true })
  }, [isMediaAsset, recordId, navigate])

  useEffect(() => {
    if (!recordId) {
      setLoading(false)
      return undefined
    }
    let active = true
    setLoading(true)
    getJSON(`${apiPath}${encodeURIComponent(recordId)}/`)
      .then((data) => {
        if (!active) return
        setRecord(data ?? {})
        setValues((current) => ({
          ...current,
          ...Object.fromEntries(formFields.map((field) => [field.name, valueFromRecord(field, data)])),
        }))
      })
      .catch((requestError) => { if (active) setFormError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [recordId, apiPath, formFields])

  const relationTargets = useMemo(() => formFields
    .filter((field) => field.type === 'relation' && field.relatedResource)
    .flatMap((field) => {
      const raw = field.relatedResource
      const key = typeof raw === 'object' ? raw.key ?? raw.slug ?? raw.endpoint : raw
      if (!key) return []
      const target = findResource(manifest, key) ?? { key }
      return [{ name: field.name, path: resourceApiPath(target) }]
    }), [formFields, manifest])

  const relationSignature = JSON.stringify(relationTargets)

  useEffect(() => {
    relationTargets.forEach(async ({ name, path }) => {
      setRelationLoading((current) => ({ ...current, [name]: true }))
      try {
        const data = await getJSON(path)
        const options = normaliseList(data).map((item) => ({
          value: String(item?.id ?? ''),
          label: objectLabel(item) || recordTitle(item),
        }))
        setRelationOptions((current) => ({ ...current, [name]: options }))
      } catch {
        setRelationOptions((current) => ({ ...current, [name]: [] }))
      } finally {
        setRelationLoading((current) => ({ ...current, [name]: false }))
      }
    })
  }, [relationSignature])

  const handleChange = useCallback((name, value) => {
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
    setFormError('')
  }, [])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    setErrors({})

    const hasUpload = formFields.some((field) => field.type === 'file' && isUpload(values[field.name]))
    const endpoint = recordId ? `${apiPath}${encodeURIComponent(recordId)}/` : apiPath

    try {
      let saved
      if (hasUpload) {
        const formData = new FormData()
        formFields.forEach((field) => {
          const value = values[field.name]
          if (field.type === 'file') {
            if (isUpload(value)) formData.append(field.name, value)
            return
          }
          formData.append(field.name, String(payloadValue(field, value) ?? ''))
        })
        saved = recordId ? await patchForm(endpoint, formData) : await postForm(endpoint, formData)
      } else {
        const payload = Object.fromEntries(formFields
          .filter((field) => field.type !== 'file')
          .map((field) => [field.name, payloadValue(field, values[field.name])]))
        saved = recordId ? await patchJSON(endpoint, payload) : await postJSON(endpoint, payload)
      }
      // Send new team members straight to their record so the single
      // "Approve & publish" button is the next thing they see.
      if (isTeamMember && !recordId && saved?.id) {
        navigate(recordPath(resource, saved.id))
        return
      }
      navigate(resourcePath(resource))
    } catch (requestError) {
      if (requestError?.data?.override) {
        setOverrideRequest(requestError.data.override)
        return
      }
      setErrors(fieldErrors(requestError))
      setFormError(requestError.message || 'We could not save this record. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleMediaVisibility = async (makeLive) => {
    if (!recordId || !record) return
    const endpoint = `${apiPath}${encodeURIComponent(recordId)}/`
    setVisibilityBusy(true)
    setVisibilityNotice('')
    setFormError('')
    setErrors({})
    try {
      if (makeLive) {
        // Approval and publication stay separate audited steps, but the Studio
        // chains them so publishing a file is one clear action.
        if (!record.safeguarding_approved && !(canOverride && record.contains_children_faces)) {
          if (!canApproveSafeguarding) {
            throw new Error('This file is waiting for safeguarding approval. A reviewer or administrator can approve it here first.')
          }
          await patchJSON(endpoint, { safeguarding_approved: true })
        }
        await patchJSON(endpoint, { status: 'published' })
      } else {
        await patchJSON(endpoint, { status: 'draft' })
      }
      const fresh = await getJSON(endpoint)
      setRecord(fresh ?? {})
      setValues((current) => ({
        ...current,
        ...Object.fromEntries(formFields.map((field) => [field.name, valueFromRecord(field, fresh ?? {})])),
      }))
      setVisibilityNotice(makeLive
        ? 'Published. The file can now be used in page content and team profiles.'
        : 'Unpublished. The file is safely back in the Studio as a draft.')
    } catch (requestError) {
      if (requestError?.data?.override) {
        setOverrideRequest(requestError.data.override)
        return
      }
      setFormError(requestError.message || 'We could not change media publication. Please try again.')
    } finally {
      setVisibilityBusy(false)
    }
  }

  const handleTeamVisibility = async (makeLive) => {
    if (!recordId || !record) return
    const endpoint = `${apiPath}${encodeURIComponent(recordId)}/`
    setVisibilityBusy(true)
    setVisibilityNotice('')
    setFormError('')
    setErrors({})
    try {
      if (makeLive) {
        // Approval and publication stay separate audited steps, but the
        // Studio chains them so the owner only has to click once.
        if (!record.safeguarding_approved) {
          if (!canApproveSafeguarding) {
            throw new Error('This member is waiting for safeguarding approval. A reviewer or administrator can approve them here first.')
          }
          await patchJSON(endpoint, { safeguarding_approved: true })
        }
        await patchJSON(endpoint, { status: 'published' })
      } else {
        await patchJSON(endpoint, { status: 'draft', is_active: false })
      }
      const fresh = await getJSON(endpoint)
      setRecord(fresh ?? {})
      setVisibilityNotice(makeLive
        ? 'Live on the website. Their card now appears in the leadership section.'
        : 'Hidden from the website. Their record is safe in the Studio as a draft.')
    } catch (requestError) {
      if (requestError?.data?.override) {
        setOverrideRequest(requestError.data.override)
        return
      }
      setFormError(requestError.message || 'We could not change website visibility. Please try again.')
    } finally {
      setVisibilityBusy(false)
    }
  }

  const handlePublishWithOverride = async () => {
    if (!recordId || !record) return
    const endpoint = `${apiPath}${encodeURIComponent(recordId)}/`
    setVisibilityBusy(true)
    setVisibilityNotice('')
    setFormError('')
    setErrors({})
    try {
      await patchJSON(endpoint, { status: 'published' })
      const fresh = await getJSON(endpoint)
      setRecord(fresh ?? {})
      setVisibilityNotice('Published. This record is now live on the public website.')
    } catch (requestError) {
      if (requestError?.data?.override) {
        setOverrideRequest(requestError.data.override)
        return
      }
      setFormError(requestError.message || 'We could not publish this record. Please try again.')
    } finally {
      setVisibilityBusy(false)
    }
  }

  const handleOverride = async (reason) => {
    if (!overrideRequest || !recordId) return
    const endpoint = `${apiPath}${encodeURIComponent(recordId)}/`
    setOverrideBusy(true)
    setVisibilityNotice('')
    setFormError('')
    try {
      await postJSON('studio/override/', {
        resource: overrideRequest.resource,
        ids: overrideRequest.ids,
        action: overrideRequest.action,
        reason,
      })
      const fresh = await getJSON(endpoint)
      setRecord(fresh ?? {})
      setValues((current) => ({
        ...current,
        ...Object.fromEntries(formFields.map((field) => [field.name, valueFromRecord(field, fresh ?? {})])),
      }))
      setOverrideRequest(null)
      setVisibilityNotice(
        overrideRequest.action === 'publish'
          ? 'Override recorded. This record is now published and the reason is saved in the activity log.'
          : 'Override recorded. Safeguarding approval is saved and the reason is in the activity log.',
      )
    } catch (requestError) {
      setFormError(requestError.message || 'We could not record this override. Please try again.')
      setOverrideRequest(null)
    } finally {
      setOverrideBusy(false)
    }
  }

  if (manifestLoading) return <StudioLoading label="Loading studio manifest…" />
  if (manifestError) return <StudioError message={manifestError.message} onRetry={refreshManifest} />
  if (!resource) return <StudioError message={`“${resourceKey}” is not available in the studio manifest.`} />

  const safeguardingFields = formFields.filter(isSafeguardingField)
  const readOnlyMode = Boolean(recordId && !canEdit)
  const deniedCreate = Boolean(!recordId && !canCreate)
  const readOnlyNames = new Set(readOnlyFields.map((field) => field.name))
  const readOnlyValues = [
    ...readOnlyFields.map((field) => ({ label: field.label ?? humanLabel(field.name), value: displayValue(record?.[field.name], field) })),
    ...['id', 'created_at', 'updated_at'].flatMap((name) => (
      !readOnlyNames.has(name) && record?.[name] !== null && record?.[name] !== undefined && record?.[name] !== ''
        ? [{ label: humanLabel(name), value: displayValue(record[name]) }]
        : []
    )),
  ]
  const showTeamVisibility = isTeamMember && Boolean(recordId) && !safeguardingReviewer
  const teamIsLive = Boolean(
    record && record.status === 'published' && record.is_active && record.safeguarding_approved,
  )
  const showMediaVisibility = isMediaAsset && Boolean(recordId) && !safeguardingReviewer
  const mediaIsLive = Boolean(record && record.status === 'published' && record.safeguarding_approved)
  const fieldGroups = groupFormFields(formFields)

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow={resource.label || humanLabel(resource.key)}
        title={recordId
          ? `Edit ${recordTitle(record) === 'Untitled record' ? resource.singularLabel || humanLabel(resource.key) : recordTitle(record)}`
          : `New ${resource.singularLabel || humanLabel(resource.key)}`}
        description={recordId ? 'Update the details below and save your changes.' : 'Complete the details below to create a new record.'}
        icon={studioResourceIcon(resource.key)}
        actions={
          <Link className="studio-btn studio-btn--secondary studio-btn--sm" to={resourcePath(resource)}>
            <Icon name="arrowLeft" /> Back to list
          </Link>
        }
      />

      {recordId && record && fields.some((field) => field.name === 'status') && (
        <div className={`studio-record-status studio-record-status--${previewStatus(record).tone}`}>
          <span className="studio-record-status__dot" aria-hidden="true" />
          <div>
            <strong>{previewStatus(record).status}</strong>
            <p>
              {String(record.status || '').toLowerCase() === 'published'
                ? record.safeguarding_approved
                  ? 'This record is live on the public website.'
                  : 'This record is marked published but is still waiting for safeguarding approval.'
                : 'This record is not visible on the public website until it is published.'}
            </p>
          </div>
          <StudioChip
            label={record.safeguarding_approved ? 'Safeguarding approved' : 'Safeguarding review'}
            tone={record.safeguarding_approved ? 'positive' : 'pending'}
            icon="shield"
          />
          {canOverride && String(record.status || '').toLowerCase() !== 'published' && (
            <button
              className="studio-btn studio-btn--secondary studio-btn--sm studio-record-status__override"
              type="button"
              onClick={handlePublishWithOverride}
              disabled={visibilityBusy}
              title="Publishes the last saved version of this record."
            >
              <Icon name="shield" /> {visibilityBusy ? 'Checking…' : 'Override and publish'}
            </button>
          )}
        </div>
      )}

      {deniedCreate ? (
        <StudioError message="Your studio role does not allow creating records in this section." />
      ) : loading ? (
        <StudioLoading label="Loading record…" />
      ) : (
        <form className="studio-form" onSubmit={handleSubmit} noValidate>
          {formError && <div className="studio-alert studio-alert--error" role="alert">{formError}</div>}
          {visibilityNotice && <div className="studio-alert studio-alert--success" role="status">{visibilityNotice}</div>}

          {showTeamVisibility && (
            <section className="studio-card studio-team-visibility" aria-label="Website visibility">
              <div className="studio-card__header">
                <h2><Icon name="user" /> Website visibility</h2>
              </div>
              <div className="studio-card__body">
                <div className="studio-team-visibility__state">
                  <span className={`studio-team-visibility__dot${teamIsLive ? ' is-live' : ''}`} aria-hidden="true" />
                  <div>
                    <strong>{teamIsLive ? 'Live on the website' : 'Not visible yet'}</strong>
                    <p>
                      {teamIsLive
                        ? 'This member appears in the leadership section of Our Story.'
                        : record?.safeguarding_approved
                          ? 'Safeguarding approved. One click puts them on the website.'
                          : 'Publishing records the safeguarding approval and puts them live in one go.'}
                    </p>
                  </div>
                </div>
                <div className="studio-team-visibility__actions">
                  {teamIsLive ? (
                    <>
                      <Link className="studio-btn studio-btn--secondary" to="/our-story#team" target="_blank" rel="noreferrer">
                        <Icon name="page" /> View leadership
                      </Link>
                      <button className="studio-btn studio-btn--ghost" type="button" onClick={() => handleTeamVisibility(false)} disabled={visibilityBusy}>
                        <Icon name="close" /> {visibilityBusy ? 'Updating…' : 'Hide from website'}
                      </button>
                    </>
                  ) : (
                    <button
                      className="studio-btn studio-btn--primary"
                      type="button"
                      onClick={() => handleTeamVisibility(true)}
                      disabled={visibilityBusy || (!record?.safeguarding_approved && !canApproveSafeguarding)}
                    >
                      <Icon name="check" />
                      {visibilityBusy ? 'Publishing…' : record?.safeguarding_approved ? 'Publish to website' : 'Approve & publish'}
                    </button>
                  )}
                </div>
                {!teamIsLive && (
                  <p className="studio-team-visibility__hint">Publishing uses the last saved details, so save any edits first.</p>
                )}
                {!teamIsLive && !record?.safeguarding_approved && !canApproveSafeguarding && (
                  <p className="studio-team-visibility__hint">
                    A safeguarding reviewer needs to approve this member before they can go live.
                  </p>
                )}
              </div>
            </section>
          )}

          {showMediaVisibility && (
            <section className="studio-card studio-team-visibility" aria-label="Media publication">
              <div className="studio-card__header">
                <h2><Icon name="image" /> Website visibility</h2>
              </div>
              <div className="studio-card__body">
                <div className="studio-team-visibility__state">
                  <span className={`studio-team-visibility__dot${mediaIsLive ? ' is-live' : ''}`} aria-hidden="true" />
                  <div>
                    <strong>{mediaIsLive ? 'Published for website use' : 'Not published yet'}</strong>
                    <p>
                      {mediaIsLive
                        ? 'This file has passed safeguarding review and can be used in pages and team profiles.'
                        : record?.safeguarding_approved
                          ? 'Safeguarding approved. One click publishes it for website use.'
                          : 'Publishing records the safeguarding approval and makes the file available in one go.'}
                    </p>
                  </div>
                </div>
                <div className="studio-team-visibility__actions">
                  {mediaIsLive ? (
                    <>
                      {record?.file_url && (
                        <a className="studio-btn studio-btn--secondary" href={record.file_url} target="_blank" rel="noreferrer">
                          <Icon name="image" /> Open file
                        </a>
                      )}
                      <button className="studio-btn studio-btn--ghost" type="button" onClick={() => handleMediaVisibility(false)} disabled={visibilityBusy}>
                        <Icon name="close" /> {visibilityBusy ? 'Updating…' : 'Unpublish'}
                      </button>
                    </>
                  ) : (
                    <button
                      className="studio-btn studio-btn--primary"
                      type="button"
                      onClick={() => handleMediaVisibility(true)}
                      disabled={visibilityBusy || (!record?.safeguarding_approved && !canApproveSafeguarding)}
                    >
                      <Icon name="check" />
                      {visibilityBusy ? 'Publishing…' : record?.safeguarding_approved ? 'Publish for website use' : 'Approve & publish'}
                    </button>
                  )}
                </div>
                {!mediaIsLive && (
                  <p className="studio-team-visibility__hint">Publishing uses the last saved details, so save any edits first.</p>
                )}
                {!mediaIsLive && !record?.safeguarding_approved && !canApproveSafeguarding && (
                  <p className="studio-team-visibility__hint">
                    A safeguarding reviewer needs to approve this file before it can be published.
                  </p>
                )}
                {mediaIsLive && record?.file_url && (
                  <p className="studio-team-visibility__hint studio-media-url">Use this URL in page image fields and team profiles: <code>{record.file_url}</code></p>
                )}
              </div>
            </section>
          )}

          {resource.key === 'media-assets' && record?.preview_url && (
            <section className="studio-card studio-media-preview" aria-label="Private media preview">
              <div className="studio-card__header"><h2><Icon name="image" /> Private media preview</h2></div>
              <div className="studio-card__body">
                {String(record.content_type || '').startsWith('image/') ? (
                  <img src={record.preview_url} alt={record.alt_text || record.title || 'Media awaiting safeguarding review'} />
                ) : String(record.content_type || '').startsWith('video/') ? (
                  <video src={record.preview_url} controls preload="metadata">Your browser cannot play this video.</video>
                ) : (
                  <a href={record.preview_url} target="_blank" rel="noreferrer">Open private document preview</a>
                )}
                <p>This preview link is temporary and available only through the authenticated Studio record.</p>
              </div>
            </section>
          )}

          {safeguardingFields.length > 0 && (
            <div className="studio-notice studio-notice--soft">
              <span className="studio-notice__icon"><Icon name="check" /></span>
              <div>
                <strong>Safeguarding check</strong>
                <p>Review the safeguarding fields carefully before saving this record.</p>
              </div>
            </div>
          )}

          <section className="studio-card" aria-label="Record details">
            <div className="studio-card__header">
              <h2><Icon name="list" /> Details</h2>
            </div>
            <div className="studio-card__body">
              {formFields.length ? (
                <div className="studio-form-sections">
                  {fieldGroups.map((group, index) => (
                    <FormSection
                      key={group.key}
                      id={`studio-form-group-${resource.key}-${group.key}`}
                      group={group}
                      defaultOpen={index === 0}
                      hasError={group.fields.some((field) => Boolean(errors[field.name]))}
                    >
                      <div className="studio-form-grid">
                        {group.fields.map((field) => {
                          const choices = field.type === 'relation'
                            ? relationOptions[field.name] ?? []
                            : normaliseChoices(field.choices)
                          return (
                            <div
                              className={`studio-form-grid__item${['textarea', 'file'].includes(field.type) ? ' studio-form-grid__item--wide' : ''}`}
                              key={field.name}
                            >
                              <StudioField
                                field={field}
                                value={values[field.name]}
                                onChange={handleChange}
                                error={errors[field.name]}
                                choices={choices}
                                loadingOptions={relationLoading[field.name]}
                                allowUpload={canOverride && field.widget === 'media'}
                                idPrefix={`studio-record-${resource.key}`}
                              />
                            </div>
                          )
                        })}
                      </div>
                    </FormSection>
                  ))}
                </div>
              ) : (
                <StudioEmpty title="No editable fields" message="This resource does not expose any editable fields." />
              )}
            </div>
          </section>

          {readOnlyValues.length > 0 && (
            <section className="studio-card" aria-label="Record information">
              <div className="studio-card__header"><h2><Icon name="info" /> Record information</h2></div>
              <div className="studio-card__body">
                <dl className="studio-readonly">
                  {readOnlyValues.map((item, index) => (
                    <div className="studio-readonly__item" key={`${item.label}-${index}`}>
                      <dt>{item.label}</dt>
                      <dd>{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          )}

          {!readOnlyMode && formFields.length > 0 && (
            <div className="studio-form-actions">
              <button className="studio-btn studio-btn--primary" type="submit" disabled={saving}>
                <Icon name="save" /> {saving ? 'Saving…' : recordId ? 'Save changes' : 'Create record'}
              </button>
              {!safeguardingReviewer && (
                <button className="studio-btn studio-btn--secondary" type="button" onClick={() => setPreviewOpen(true)}>
                  <Icon name="page" /> Preview before publishing
                </button>
              )}
              <Link className="studio-btn studio-btn--ghost" to={resourcePath(resource)}><Icon name="close" /> Cancel</Link>
            </div>
          )}
        </form>
      )}

      {previewOpen && !safeguardingReviewer && (
        <StudioPreview
          resource={resource}
          record={{ ...(record ?? {}), ...values }}
          fields={fields}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      <StudioOverride
        request={overrideRequest}
        resourceLabel={(resource?.singularLabel || resource?.label || 'record').toLowerCase()}
        busy={overrideBusy}
        onCancel={() => { if (!overrideBusy) setOverrideRequest(null) }}
        onConfirm={handleOverride}
      />
    </div>
  )
}
