import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { getJSON, patchForm, patchJSON, postForm, postJSON } from '../api'
import Icon from '../components/Icon'
import StudioField from './StudioField'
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
  recordTitle,
  resourcePath,
  studioResourceIcon,
} from './studioHelpers'
import { findResource, resourceApiPath } from './studioManifest'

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

export default function StudioRecordForm() {
  const { resource: resourceKey, id: recordId } = useParams()
  const { manifest, loading: manifestLoading, error: manifestError, refresh: refreshManifest } = useOutletContext()
  const navigate = useNavigate()
  const resource = findResource(manifest, resourceKey)
  const apiPath = resourceApiPath(resource ?? resourceKey)

  const fields = useMemo(() => (Array.isArray(resource?.fields) ? resource.fields : []), [resource])
  const allowedMethods = resource?.allowedMethods ?? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  const canCreate = allowedMethods.includes('POST')
  const canEdit = allowedMethods.includes('PUT') || allowedMethods.includes('PATCH')
  const roles = manifest?.roles ?? []
  const safeguardingReviewer = roles.includes('Safeguarding Reviewer') && !roles.includes('Studio Administrator')
  const formFields = useMemo(() => {
    if (!canEdit && recordId) return []
    if (!canCreate && !recordId) return []
    return fields.filter((field) => field && !field.read_only && (
      safeguardingReviewer ? field.name === 'safeguarding_approved' : field.name !== 'safeguarding_approved'
    ))
  }, [fields, canEdit, canCreate, recordId, safeguardingReviewer])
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

  const resetFields = useCallback(() => {
    setValues(Object.fromEntries(formFields.map((field) => [field.name, initialFieldValue(field)])))
    setErrors({})
    setFormError('')
    setRecord(null)
  }, [formFields])

  useEffect(() => {
    resetFields()
  }, [resetFields])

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
        if (recordId) await patchForm(endpoint, formData)
        else await postForm(endpoint, formData)
      } else {
        const payload = Object.fromEntries(formFields
          .filter((field) => field.type !== 'file')
          .map((field) => [field.name, payloadValue(field, values[field.name])]))
        if (recordId) await patchJSON(endpoint, payload)
        else await postJSON(endpoint, payload)
      }
      navigate(resourcePath(resource))
    } catch (requestError) {
      setErrors(fieldErrors(requestError))
      setFormError(requestError.message || 'We could not save this record. Please try again.')
    } finally {
      setSaving(false)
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

      {deniedCreate ? (
        <StudioError message="Your studio role does not allow creating records in this section." />
      ) : loading ? (
        <StudioLoading label="Loading record…" />
      ) : (
        <form className="studio-form" onSubmit={handleSubmit} noValidate>
          {formError && <div className="studio-alert studio-alert--error" role="alert">{formError}</div>}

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
                <div className="studio-form-grid">
                  {formFields.map((field) => {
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
                          idPrefix={`studio-record-${resource.key}`}
                        />
                      </div>
                    )
                  })}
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
    </div>
  )
}
