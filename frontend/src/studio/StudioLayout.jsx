import { useCallback, useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../auth'
import Icon from '../components/Icon'
import { getBranding, refreshBranding, themeStyle } from '../siteBranding'
import StudioGlobalSearch from './StudioGlobalSearch'
import { resourcePath, siteUrl, studioGroupIcon, studioResourceIcon } from './studioHelpers'
import { resourcesForGroup, sortedGroups, useStudioManifest } from './studioManifest'

const FRIENDLY_RESOURCE_LABELS = {
  'media-assets': 'Media library',
  'page-sections': 'Page sections',
  'ui-strings': 'Interface labels',
  settings: 'Site settings',
  brand: 'Brand & logo',
  themes: 'Theme records',
}

function resourceLabel(resource) {
  return FRIENDLY_RESOURCE_LABELS[resource?.key] ?? resource?.label ?? 'Resource'
}

function navClass({ isActive }) {
  return isActive ? 'studio-nav__link studio-nav__link--active' : 'studio-nav__link'
}

const NAV_COLLAPSED_KEY = 'studio-nav-collapsed-groups'

function readCollapsedGroups() {
  if (typeof window === 'undefined') return new Set()
  try {
    const parsed = JSON.parse(window.localStorage.getItem(NAV_COLLAPSED_KEY) || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function sectionLabel(pathname, manifest) {
  if (pathname === '/studio') return 'Dashboard'
  if (pathname.startsWith('/studio/visits')) return 'Home visits'
  if (pathname.startsWith('/studio/upload')) return 'Upload media'
  if (pathname.startsWith('/studio/appearance')) return 'Appearance'
  if (pathname.startsWith('/studio/account')) return 'Account'
  if (pathname.startsWith('/studio/preview')) return 'Page preview'
  if (pathname.startsWith('/studio/logs')) return 'Studio logs'
  const match = pathname.match(/^\/studio\/resources\/([^/]+)/)
  if (match) {
    const resource = manifest?.resources?.find((item) => item.key === decodeURIComponent(match[1]))
    return resource ? resourceLabel(resource) : 'Resources'
  }
  return 'Studio'
}

export default function StudioLayout() {
  const { user, logout } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState(readCollapsedGroups)
  const [branding, setBranding] = useState(() => getBranding())
  const { manifest, loading, error, refresh } = useStudioManifest()

  const groups = useMemo(() => sortedGroups(manifest), [manifest])
  const website = siteUrl()
  const current = sectionLabel(location.pathname, manifest)
  const brand = branding?.brand
  const theme = branding?.adminTheme
  const adminThemeStyle = useMemo(() => themeStyle(theme), [theme])
  const roleLabel = user?.is_superuser ? 'Studio Administrator' : (user?.roles ?? []).join(', ')
  const isStudioAdmin = Boolean(user?.is_superuser || user?.roles?.includes('Studio Administrator'))
  const canUploadMedia = Boolean(manifest?.resources?.find((item) => item.key === 'media-assets')?.allowedMethods?.includes('POST'))
  const canManageAppearance = Boolean(manifest?.resources?.find((item) => item.key === 'themes')?.allowedMethods?.includes('POST')) || isStudioAdmin
  const canPreviewContent = Boolean(isStudioAdmin || user?.roles?.includes('Content Editor') || user?.roles?.includes('Safeguarding Reviewer') || (user?.is_staff && !user?.roles?.length))

  const reloadBranding = useCallback(async () => {
    const next = await refreshBranding()
    setBranding(next)
    return next
  }, [])

  useEffect(() => {
    let active = true
    reloadBranding()
      .then((next) => { if (active) setBranding(next) })
      .catch(() => {})
    return () => { active = false }
  }, [reloadBranding])

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.title = `${current} · 254 Active Love Studio`
    let description = document.querySelector('meta[name="description"]')
    if (!description) {
      description = document.createElement('meta')
      description.setAttribute('name', 'description')
      document.head.appendChild(description)
    }
    description.setAttribute('content', 'Private content and publishing studio for 254 Active Love.')
  }, [current])

  useEffect(() => {
    if (!menuOpen) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    document.body.classList.add('studio-no-scroll')
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.body.classList.remove('studio-no-scroll')
    }
  }, [menuOpen])

  const toggleGroup = (key) => {
    setCollapsedGroups((currentGroups) => {
      const next = new Set(currentGroups)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(NAV_COLLAPSED_KEY, JSON.stringify([...collapsedGroups]))
    } catch {
      // Navigation still works when storage is unavailable.
    }
  }, [collapsedGroups])

  const handleLogout = async () => {
    try {
      await logout()
    } catch {
      // The local session is cleared even if the request cannot be completed.
    } finally {
      navigate('/studio/login', { replace: true })
    }
  }

  return (
    <div className="studio-shell al-studio" style={adminThemeStyle}>
      <a className="studio-skip-link" href="#studio-content">Skip to studio content</a>

      {menuOpen && (
        <button
          className="studio-backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <aside id="studio-navigation" className={`studio-sidebar${menuOpen ? ' studio-sidebar--open' : ''}`}>
        <div className="studio-sidebar__brand">
          {brand?.logo_url ? (
            <img src={brand.logo_url} alt={brand.alt_text || '254 Active Love'} />
          ) : (
            <span className="studio-sidebar__mark" aria-hidden="true">254</span>
          )}
          <span className="studio-sidebar__brand-text">
            <strong>ACTIVE LOVE</strong>
            <small>STUDIO</small>
          </span>
        </div>

        <nav className="studio-nav" aria-label="Studio navigation">
          <NavLink to="/studio" end className={navClass}>
            <Icon name="dashboard" /> Dashboard
          </NavLink>

          <NavLink
            to="/studio/visits"
            className={({ isActive }) => `studio-nav__link studio-nav__link--spotlight${isActive ? ' studio-nav__link--active' : ''}`}
          >
            <Icon name="home" /> Home visits
            <span className="studio-nav__tag">Photos</span>
          </NavLink>

          {loading && <p className="studio-nav__message">Loading resources…</p>}
          {error && <p className="studio-nav__message studio-nav__message--error">Resources unavailable.</p>}

          {groups.map((group) => {
            const resources = resourcesForGroup(manifest, group.key)
              .filter((resource) => resource.key !== 'themes' && resource.key !== 'home-visits')
            const showAppearance = group.key === 'site' && canManageAppearance
            if (!resources.length && !showAppearance) return null
            const collapsed = collapsedGroups.has(group.key)
            const panelId = `studio-nav-group-${group.key}`
            return (
              <div className="studio-nav__group" key={group.key}>
                <button
                  className="studio-nav__heading studio-nav__heading--button"
                  type="button"
                  aria-expanded={!collapsed}
                  aria-controls={panelId}
                  onClick={() => toggleGroup(group.key)}
                >
                  <Icon name={studioGroupIcon(group.key)} /> {group.label}
                  <Icon name="chevronDown" className={`studio-nav__chevron${collapsed ? ' is-collapsed' : ''}`} />
                </button>
                <div id={panelId} className="studio-nav__panel" hidden={collapsed}>
                  {showAppearance && (
                    <NavLink to="/studio/appearance" className={navClass}>
                      <Icon name="palette" /> Appearance
                      <span className="studio-nav__tag">Themes</span>
                    </NavLink>
                  )}
                  {resources.map((resource) => (
                    <NavLink
                      key={resource.key}
                      to={resourcePath(resource)}
                      className={navClass}
                    >
                      <Icon name={studioResourceIcon(resource.key)} /> {resourceLabel(resource)}
                    </NavLink>
                  ))}
                </div>
              </div>
            )
          })}

          <div className="studio-nav__group">
            <p className="studio-nav__heading"><Icon name="grid" /> Workspace</p>
            {canUploadMedia && (
              <NavLink to="/studio/upload" className={navClass}>
                <Icon name="upload" /> Upload media
              </NavLink>
            )}
            {isStudioAdmin && (
              <NavLink to="/studio/logs" className={navClass}>
                <Icon name="history" /> Studio logs
              </NavLink>
            )}
            {canPreviewContent && (
              <NavLink to="/studio/preview/our-story" className={navClass}>
                <Icon name="page" /> Page preview
              </NavLink>
            )}
            <NavLink to="/studio/account" className={navClass}>
              <Icon name="user" /> Account
            </NavLink>
          </div>
        </nav>

        <div className="studio-sidebar__footer">
          <a href={website} target="_blank" rel="noreferrer"><Icon name="external" /> {website}</a>
          {canManageAppearance ? (
            <NavLink to="/studio/appearance" className="studio-sidebar__theme">
              <Icon name="palette" /> {theme?.name ? `${theme.name} · ${theme.scope_label || theme.scopeLabel || 'Both'}` : 'Default appearance'}
            </NavLink>
          ) : theme?.name ? (
            <span><Icon name="palette" /> Theme: {theme.name}</span>
          ) : null}
        </div>
      </aside>

      <div className="studio-main">
        <header className="studio-header">
          <div className="studio-header__inner">
            <button
              className="studio-menu-toggle"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="studio-navigation"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon name={menuOpen ? 'close' : 'menu'} />
              <span className="studio-sr-only">Toggle studio navigation</span>
            </button>

            <div className="studio-header__context">
              <span><Icon name="grid" /> Studio workspace</span>
              <strong><Icon name="page" /> {current}</strong>
            </div>

            <StudioGlobalSearch manifest={manifest} />

            <div className="studio-header__actions">
              {canUploadMedia && (
                <NavLink className="studio-header__quick" to="/studio/upload">
                  <Icon name="upload" /> Upload
                </NavLink>
              )}
              <a className="studio-header__website" href={website} target="_blank" rel="noreferrer" title={website}>
                View website <Icon name="external" />
              </a>
              <span className="studio-header__user" title={roleLabel || 'Studio access'}>
                <Icon name="user" /> {user?.username || 'Account'}{roleLabel ? ` · ${roleLabel}` : ''}
              </span>
              <button className="studio-btn studio-btn--ghost studio-btn--sm" type="button" onClick={handleLogout}>
                <Icon name="logout" /> Log out
              </button>
            </div>
          </div>
        </header>

        <main id="studio-content" className="studio-content">
          <Outlet context={{
            manifest,
            loading,
            error,
            refresh,
            branding,
            refreshBranding: reloadBranding,
          }} />
        </main>
      </div>
    </div>
  )
}
