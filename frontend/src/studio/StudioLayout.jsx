import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useSession } from '../auth'
import Icon from '../components/Icon'
import { getBranding, refreshBranding } from '../siteBranding'
import StudioGlobalSearch from './StudioGlobalSearch'
import { resourcePath, siteUrl, studioGroupIcon, studioResourceIcon } from './studioHelpers'
import { resourcesForGroup, sortedGroups, useStudioManifest } from './studioManifest'

function navClass({ isActive }) {
  return isActive ? 'studio-nav__link studio-nav__link--active' : 'studio-nav__link'
}

function sectionLabel(pathname, manifest) {
  if (pathname === '/studio') return 'Dashboard'
  if (pathname.startsWith('/studio/upload')) return 'Upload media'
  if (pathname.startsWith('/studio/account')) return 'Account'
  if (pathname.startsWith('/studio/preview')) return 'Page preview'
  if (pathname.startsWith('/studio/logs')) return 'Studio logs'
  const match = pathname.match(/^\/studio\/resources\/([^/]+)/)
  if (match) {
    const resource = manifest?.resources?.find((item) => item.key === decodeURIComponent(match[1]))
    return resource?.label ?? 'Resources'
  }
  return 'Studio'
}

export default function StudioLayout() {
  const { user, logout } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [branding, setBranding] = useState(() => getBranding())
  const { manifest, loading, error, refresh } = useStudioManifest()

  const groups = useMemo(() => sortedGroups(manifest), [manifest])
  const website = siteUrl()
  const current = sectionLabel(location.pathname, manifest)
  const brand = branding?.brand
  const theme = branding?.theme
  const roleLabel = user?.is_superuser ? 'Studio Administrator' : (user?.roles ?? []).join(', ')
  const isStudioAdmin = Boolean(user?.is_superuser || user?.roles?.includes('Studio Administrator'))
  const canUploadMedia = Boolean(manifest?.resources?.find((item) => item.key === 'media-assets')?.allowedMethods?.includes('POST'))
  const canPreviewContent = Boolean(isStudioAdmin || user?.roles?.includes('Content Editor') || user?.roles?.includes('Safeguarding Reviewer') || (user?.is_staff && !user?.roles?.length))

  useEffect(() => {
    let active = true
    refreshBranding()
      .then((next) => { if (active) setBranding(next) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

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
    <div className="studio-shell al-studio">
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

          {loading && <p className="studio-nav__message">Loading resources…</p>}
          {error && <p className="studio-nav__message studio-nav__message--error">Resources unavailable.</p>}

          {groups.map((group) => {
            const resources = resourcesForGroup(manifest, group.key)
            if (!resources.length) return null
            return (
              <div className="studio-nav__group" key={group.key}>
                <p className="studio-nav__heading"><Icon name={studioGroupIcon(group.key)} /> {group.label}</p>
                {resources.map((resource) => (
                  <NavLink
                    key={resource.key}
                    to={resourcePath(resource)}
                    className={navClass}
                  >
                    <Icon name={studioResourceIcon(resource.key)} /> {resource.label}
                  </NavLink>
                ))}
              </div>
            )
          })}

          <div className="studio-nav__group">
            <p className="studio-nav__heading"><Icon name="grid" /> Workspace</p>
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
            {canUploadMedia && (
              <NavLink to="/studio/upload" className={navClass}>
                <Icon name="upload" /> Upload media
              </NavLink>
            )}
            <NavLink to="/studio/account" className={navClass}>
              <Icon name="user" /> Account
            </NavLink>
          </div>
        </nav>

        <div className="studio-sidebar__footer">
          <a href={website} target="_blank" rel="noreferrer"><Icon name="external" /> {website}</a>
          {theme?.name && <span><Icon name="palette" /> Theme: {theme.name}</span>}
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

            <StudioGlobalSearch />

            <div className="studio-header__actions">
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
          <Outlet context={{ manifest, loading, error, refresh }} />
        </main>
      </div>
    </div>
  )
}
