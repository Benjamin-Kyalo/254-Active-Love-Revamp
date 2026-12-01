import { getJSON } from './api'

let cached = { theme: null, brand: null, settings: {} }

export function getBranding() {
  return cached
}

export function getSiteSettings() {
  return cached.settings || {}
}

export function getSiteSetting(key, fallback = '') {
  return getSiteSettings()[key] ?? fallback
}

export function withAlpha(hex, alpha) {
  const value = hex.replace('#', '')
  const r = parseInt(value.slice(0, 2), 16)
  const g = parseInt(value.slice(2, 4), 16)
  const b = parseInt(value.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function applyTheme(theme) {
  if (!theme?.variables) return
  Object.entries(theme.variables).forEach(([name, value]) => {
    if (/^--[a-z0-9-]+$/i.test(name) && /^#[0-9a-f]{6}$/i.test(value)) {
      const applied = name === '--line' ? withAlpha(value, 0.16) : value
      document.documentElement.style.setProperty(name, applied)
    }
  })
}

export function applyFavicon(brand) {
  if (!brand?.logo_url && !brand?.favicon_url) return
  let link = document.querySelector('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.type = (brand.favicon_url || brand.logo_url).endsWith('.png') ? 'image/png' : 'image/svg+xml'
  link.href = brand.favicon_url || brand.logo_url
}

export async function loadSiteBranding() {
  const [themeResult, brandResult, settingsResult] = await Promise.allSettled([
    getJSON('themes/active/'),
    getJSON('brand/active/'),
    getJSON('settings/'),
  ])
  const settings = settingsResult.status === 'fulfilled' && Array.isArray(settingsResult.value)
    ? Object.fromEntries(settingsResult.value.map((item) => [item.key, item.value]))
    : {}
  cached = {
    theme: themeResult.status === 'fulfilled' ? themeResult.value : null,
    brand: brandResult.status === 'fulfilled' ? brandResult.value : null,
    settings,
  }
  applyTheme(cached.theme)
  applyFavicon(cached.brand)
  return cached
}

export async function refreshBranding() {
  return loadSiteBranding()
}
