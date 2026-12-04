import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { deleteJSON, getJSON, postForm, postJSON } from '../api'
import Icon from '../components/Icon'
import StudioConfirm from './StudioConfirm'
import { StudioEmpty, StudioError, StudioLoading, StudioPageHeader } from './StudioState'

const TARGETS = [
  { value: 'admin', label: 'Admin panel', short: 'Admin only', icon: 'monitor' },
  { value: 'public', label: 'Public website', short: 'Public only', icon: 'home' },
  { value: 'both', label: 'Admin and website', short: 'Both', icon: 'sparkle' },
]

const TARGET_LOOKUP = Object.fromEntries(TARGETS.map((target) => [target.value, target]))

function previewStyle(theme) {
  const colors = theme?.colors ?? {}
  return {
    '--preview-primary': colors.primary || '#174638',
    '--preview-deep': colors.surface_deep || colors.primary_dark || '#102f25',
    '--preview-accent': colors.accent || '#e0b544',
    '--preview-soft': colors.soft || colors.accent_soft || '#eaf1ec',
    '--preview-paper': colors.paper || '#ffffff',
    '--preview-alt': colors.paper_alt || '#e5eee7',
    '--preview-ink': colors.ink || '#172b23',
    '--preview-muted': colors.muted || '#53665b',
  }
}

function themeSwatches(theme) {
  return (theme?.palette ?? []).slice(0, 6)
}

function exportTheme(theme) {
  if (!theme) return
  const payload = {
    name: theme.name,
    slug: theme.slug,
    description: theme.description || '',
    scope: theme.scope || 'both',
    colors: theme.colors ?? {},
  }
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${theme.slug || 'studio-theme'}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function ActiveSummary({ label, icon, theme }) {
  return (
    <div className={`studio-appearance-summary__card${theme ? ' is-live' : ''}`}>
      <span className="studio-appearance-summary__icon"><Icon name={icon} /></span>
      <div>
        <span>{label}</span>
        <strong>{theme?.name || 'Built-in default'}</strong>
        <small>{theme ? (theme.scopeLabel || 'Theme active') : 'Studio colours and typography'}</small>
      </div>
      <span className={`studio-appearance-summary__dot${theme ? ' is-live' : ''}`} aria-hidden="true" />
    </div>
  )
}

function ThemePreview({ theme }) {
  if (!theme) {
    return (
      <div className="studio-theme-preview studio-theme-preview--empty">
        <StudioEmpty title="Choose a theme" message="Select a palette to preview it here before applying." />
      </div>
    )
  }
  const style = previewStyle(theme)
  return (
    <div className="studio-theme-preview" style={style}>
      <div className="studio-theme-preview__heading">
        <span><Icon name="eye" /> Live palette preview</span>
        <small>{theme.name}</small>
      </div>
      <div className="studio-theme-preview__window" aria-hidden="true">
        <aside className="studio-theme-preview__sidebar">
          <span className="studio-theme-preview__mark">254</span>
          <span />
          <span />
          <span />
        </aside>
        <div className="studio-theme-preview__page">
          <span className="studio-theme-preview__eyebrow">Field notes · 2026</span>
          <h3>Stories of care, in practice.</h3>
          <p>Warm, clear and human. The palette shapes the studio around the work, not the other way around.</p>
          <span className="studio-theme-preview__button">Read the story <Icon name="arrowRight" /></span>
          <div className="studio-theme-preview__cards">
            <span />
            <span />
          </div>
        </div>
      </div>
      <div className="studio-theme-preview__palette">
        {themeSwatches(theme).map((swatch) => (
          <div key={swatch.name} title={`${swatch.label}: ${swatch.value}`}>
            <span style={{ background: swatch.value }} />
            <small>{swatch.label}</small>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function StudioAppearance() {
  const { refreshBranding } = useOutletContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedId, setSelectedId] = useState('')
  const [target, setTarget] = useState('both')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [confirm, setConfirm] = useState(null)
  const importRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const next = await getJSON('studio/appearance/')
      setData(next ?? {})
    } catch (requestError) {
      setError(requestError)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const themes = useMemo(() => (Array.isArray(data?.themes) ? data.themes : []), [data])
  const selected = useMemo(
    () => themes.find((theme) => String(theme.id) === String(selectedId)) ?? null,
    [themes, selectedId],
  )
  const activeTheme = data?.activeTheme ?? null
  const activePublic = data?.activePublic ?? null
  const activeAdmin = data?.activeAdmin ?? null
  const canManage = Boolean(data?.canManage)

  useEffect(() => {
    if (!themes.length) return
    const requested = Number(searchParams.get('theme'))
    const requestedTheme = themes.find((theme) => theme.id === requested)
    const next = requestedTheme
      ?? themes.find((theme) => String(theme.id) === String(selectedId))
      ?? activeTheme
      ?? themes[0]
    if (!next) return
    setSelectedId(String(next.id))
    setTarget(next.scope || 'both')
  }, [themes, activeTheme, searchParams, selectedId])

  const chooseTheme = (theme) => {
    setSelectedId(String(theme.id))
    setTarget(theme.scope || 'both')
    setNotice('')
    setActionError('')
    setSearchParams({ theme: String(theme.id) }, { replace: true })
  }

  const applyTheme = async () => {
    if (!selected || !canManage) return
    setBusy('apply')
    setActionError('')
    setNotice('')
    try {
      const next = await postJSON('studio/appearance/', {
        action: 'apply',
        theme: selected.id,
        scope: target,
      })
      setData(next ?? data)
      setNotice(`“${selected.name}” is now active for ${TARGET_LOOKUP[target]?.label?.toLowerCase() || 'the selected area'}.`)
      await refreshBranding?.()
    } catch (requestError) {
      setActionError(requestError.message || 'We could not apply this theme. Please try again.')
    } finally {
      setBusy('')
    }
  }

  const requestResetTheme = () => {
    if (!canManage) return
    setConfirm({ type: 'reset' })
  }

  const resetTheme = async () => {
    if (!canManage) return
    setBusy('reset')
    setActionError('')
    setNotice('')
    try {
      const next = await postJSON('studio/appearance/', { action: 'reset' })
      setData(next ?? data)
      setNotice('The built-in studio and website appearance has been restored.')
      await refreshBranding?.()
    } catch (requestError) {
      setActionError(requestError.message || 'We could not restore the default appearance.')
    } finally {
      setBusy('')
      setConfirm(null)
    }
  }

  const importTheme = async (file) => {
    if (!file || !canManage) return
    if (!String(file.name).toLowerCase().endsWith('.json')) {
      setActionError('Choose a theme JSON file to import.')
      return
    }
    setBusy('import')
    setActionError('')
    setNotice('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const next = await postForm('studio/appearance/import/', formData)
      setData(next ?? data)
      if (next?.importedTheme?.id) {
        setSelectedId(String(next.importedTheme.id))
        setTarget(next.importedTheme.scope || 'both')
        setSearchParams({ theme: String(next.importedTheme.id) }, { replace: true })
      }
      setNotice(`“${next?.importedTheme?.name || 'Theme'}” was imported. Preview it, then apply it when you are ready.`)
    } catch (requestError) {
      setActionError(requestError.message || 'We could not import that theme file.')
    } finally {
      setBusy('')
      if (importRef.current) importRef.current.value = ''
    }
  }

  const requestRemoveTheme = (theme) => {
    if (!canManage || theme.isActive) return
    setConfirm({ type: 'delete-theme', theme })
  }

  const removeTheme = async () => {
    const theme = confirm?.type === 'delete-theme' ? confirm.theme : null
    if (!theme || !canManage || theme.isActive) return
    setBusy(`delete-${theme.id}`)
    setActionError('')
    setNotice('')
    try {
      await deleteJSON(`studio/themes/${theme.id}/`)
      const next = await getJSON('studio/appearance/')
      setData(next ?? {})
      setNotice(`“${theme.name}” was deleted.`)
    } catch (requestError) {
      setActionError(requestError.message || 'We could not delete that theme.')
    } finally {
      setBusy('')
      setConfirm(null)
    }
  }

  if (loading) return <StudioLoading label="Loading appearance…" />
  if (error) return <StudioError message={error.message} onRetry={load} />

  return (
    <div className="studio-page studio-appearance-page">
      <StudioPageHeader
        eyebrow="Site appearance"
        title="Appearance"
        description="Choose the palette that represents 254 Active Love, preview it in context, and apply it to the studio, the public website, or both."
        icon="palette"
        actions={
          <>
            {selected && (
              <button className="studio-btn studio-btn--secondary studio-btn--sm" type="button" onClick={() => exportTheme(selected)}>
                <Icon name="save" /> Export JSON
              </button>
            )}
            {canManage && activeTheme && (
              <button className="studio-btn studio-btn--danger studio-btn--sm" type="button" onClick={requestResetTheme} disabled={Boolean(busy)}>
                <Icon name="refresh" /> Restore default
              </button>
            )}
          </>
        }
      />

      <section className="studio-appearance-summary" aria-label="Current appearance">
        <ActiveSummary label="Public website" icon="home" theme={activePublic} />
        <ActiveSummary label="Studio admin panel" icon="monitor" theme={activeAdmin} />
        <div className="studio-appearance-summary__note">
          <Icon name="info" />
          <span>One theme can be active at a time. Applying a theme to one area returns the other area to the built-in appearance.</span>
        </div>
      </section>

      {actionError && <div className="studio-alert studio-alert--error" role="alert">{actionError}</div>}
      {notice && <div className="studio-alert studio-alert--success" role="status">{notice}</div>}

      <div className="studio-appearance-layout">
        <div className="studio-appearance-main">
          <section className="studio-card" aria-labelledby="studio-theme-gallery-title">
            <div className="studio-card__header">
              <h2 id="studio-theme-gallery-title"><Icon name="palette" /> Theme gallery <span>{themes.length}</span></h2>
              {activeTheme && <span className="studio-appearance-current"><Icon name="check" /> Active: {activeTheme.name}</span>}
            </div>
            <div className="studio-card__body">
              {themes.length ? (
                <div className="studio-theme-grid">
                  {themes.map((theme) => {
                    const isSelected = String(theme.id) === String(selectedId)
                    return (
                      <article
                        className={`studio-theme-card${isSelected ? ' is-selected' : ''}${theme.isActive ? ' is-active' : ''}`}
                        key={theme.id}
                      >
                        <button
                          className="studio-theme-card__select"
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => chooseTheme(theme)}
                        >
                          <span className="studio-theme-card__swatches" aria-hidden="true">
                            {themeSwatches(theme).map((swatch) => (
                              <span key={swatch.name} style={{ background: swatch.value }} />
                            ))}
                          </span>
                          <span className="studio-theme-card__top">
                            <strong>{theme.name}</strong>
                            {theme.isActive && <span className="studio-theme-card__active"><Icon name="check" /> Active</span>}
                          </span>
                          <span className="studio-theme-card__description">
                            {theme.description || 'A studio-managed palette for the website and admin panel.'}
                          </span>
                          <span className="studio-theme-card__meta">
                            <span><Icon name={TARGET_LOOKUP[theme.scope]?.icon || 'sparkle'} /> {theme.scopeLabel || 'Both'}</span>
                            {isSelected && <span className="studio-theme-card__selected"><Icon name="eye" /> Previewing</span>}
                          </span>
                        </button>
                        <div className="studio-theme-card__actions">
                          <button type="button" onClick={() => exportTheme(theme)}>Export</button>
                          {canManage && !theme.isActive && (
                            <button
                              type="button"
                              className="is-danger"
                              onClick={() => requestRemoveTheme(theme)}
                              disabled={Boolean(busy)}
                            >
                              {busy === `delete-${theme.id}` ? 'Deleting…' : 'Delete'}
                            </button>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <StudioEmpty
                  title="No themes yet"
                  message="Import a theme JSON file to create your first studio palette."
                />
              )}
            </div>
          </section>

          <section className="studio-card studio-theme-import" aria-labelledby="studio-theme-import-title">
            <div className="studio-card__header">
              <h2 id="studio-theme-import-title"><Icon name="upload" /> Import a theme</h2>
            </div>
            <div className="studio-card__body">
              <div className="studio-theme-import__body">
                <span className="studio-theme-import__icon"><Icon name="document" /></span>
                <div>
                  <strong>Bring in a palette from a JSON file</strong>
                  <p>Import colours, a name, description and suggested scope. Imported themes stay inactive until you preview and apply them.</p>
                  <input
                    ref={importRef}
                    id="studio-theme-import-file"
                    type="file"
                    accept=".json,application/json"
                    disabled={!canManage || Boolean(busy)}
                    onChange={(event) => importTheme(event.target.files?.[0] ?? null)}
                  />
                  <label className="studio-btn studio-btn--secondary studio-btn--sm" htmlFor="studio-theme-import-file">
                    <Icon name="upload" /> {busy === 'import' ? 'Importing…' : 'Choose JSON file'}
                  </label>
                </div>
                <button
                  className="studio-btn studio-btn--ghost studio-btn--sm"
                  type="button"
                  onClick={() => exportTheme(selected || themes[0])}
                  disabled={!selected && !themes[0]}
                >
                  <Icon name="save" /> Download example
                </button>
              </div>
              <details className="studio-theme-import__format">
                <summary>Theme file format</summary>
                <pre>{`{
  "name": "Field journal",
  "scope": "both",
  "colors": {
    "primary": "#174638",
    "accent": "#e0b544",
    "paper": "#ffffff",
    "ink": "#172b23"
  }
}`}</pre>
                <p>Missing colours fall back to the built-in palette. Scope can be <code>admin</code>, <code>public</code> or <code>both</code>.</p>
              </details>
            </div>
          </section>
        </div>

        <aside className="studio-appearance-side" aria-label="Preview and apply">
          <div className="studio-card studio-appearance-apply">
            <div className="studio-card__header">
              <h2><Icon name="palette" /> {selected ? selected.name : 'Select a theme'}</h2>
            </div>
            <div className="studio-card__body">
              <ThemePreview theme={selected} />

              <fieldset className="studio-target-picker" disabled={!selected || !canManage || Boolean(busy)}>
                <legend>Apply this theme to</legend>
                {TARGETS.map((option) => (
                  <label className={`studio-target-picker__option${target === option.value ? ' is-selected' : ''}`} key={option.value}>
                    <input
                      type="radio"
                      name="theme-scope"
                      value={option.value}
                      checked={target === option.value}
                      onChange={() => setTarget(option.value)}
                    />
                    <span><Icon name={option.icon} /> {option.short}</span>
                    <small>{option.label}</small>
                  </label>
                ))}
              </fieldset>

              <button
                className="studio-btn studio-btn--primary studio-btn--wide"
                type="button"
                onClick={applyTheme}
                disabled={!selected || !canManage || Boolean(busy)}
              >
                <Icon name="sparkle" /> {busy === 'apply' ? 'Applying…' : `Apply to ${TARGET_LOOKUP[target]?.short?.toLowerCase() || 'selected area'}`}
              </button>

              {!canManage && (
                <p className="studio-appearance-side__note"><Icon name="lock" /> Only a Studio Administrator can apply or import themes.</p>
              )}
              <p className="studio-appearance-side__note">
                <Icon name="info" /> Applying changes the live appearance immediately. Files already published are not affected.
              </p>
              <Link className="studio-appearance-side__link" to="/studio/resources/themes">
                <Icon name="list" /> Advanced theme records
              </Link>
            </div>
          </div>
        </aside>
      </div>

      <StudioConfirm
        open={Boolean(confirm)}
        title={confirm?.type === 'delete-theme'
          ? `Delete the theme “${confirm.theme?.name ?? ''}”?`
          : 'Restore the built-in appearance?'}
        description={confirm?.type === 'delete-theme'
          ? 'This permanently deletes the theme. Published content and uploaded files are not affected.'
          : 'This replaces the active studio and website theme with the built-in palette. Published content and uploaded files are not affected.'}
        confirmLabel={confirm?.type === 'delete-theme' ? 'Delete theme' : 'Restore default'}
        tone="danger"
        busy={Boolean(busy)}
        onCancel={() => { if (!busy) setConfirm(null) }}
        onConfirm={confirm?.type === 'delete-theme' ? removeTheme : resetTheme}
      />
    </div>
  )
}
