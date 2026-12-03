import { getJSON } from './api'

let cached = { theme: null, adminTheme: null, brand: null, settings: {} }
let appliedRootKeys = new Set()

const THEME_VALUE_PATTERN = /^#[0-9a-f]{6}$/i
const THEME_VARIABLE_PATTERN = /^--[a-z0-9-]+$/i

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
  const value = String(hex || '').replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(value)) return hex
  const r = parseInt(value.slice(0, 2), 16)
  const g = parseInt(value.slice(2, 4), 16)
  const b = parseInt(value.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function themeStyle(theme) {
  if (!theme?.variables) return {}
  const style = {}
  Object.entries(theme.variables).forEach(([name, value]) => {
    if (!THEME_VARIABLE_PATTERN.test(name) || !THEME_VALUE_PATTERN.test(String(value))) return
    style[name] = name === '--line' ? withAlpha(value, 0.16) : value
  })
  return style
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return
  const next = themeStyle(theme)
  appliedRootKeys.forEach((name) => {
    if (!(name in next)) document.documentElement.style.removeProperty(name)
  })
  Object.entries(next).forEach(([name, value]) => {
    document.documentElement.style.setProperty(name, value)
  })
  appliedRootKeys = new Set(Object.keys(next))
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
  const [publicThemeResult, adminThemeResult, brandResult, settingsResult] = await Promise.allSettled([
    getJSON('themes/active/?scope=public'),
    getJSON('themes/active/?scope=admin'),
    getJSON('brand/active/'),
    getJSON('settings/'),
  ])
  const settings = settingsResult.status === 'fulfilled' && Array.isArray(settingsResult.value)
    ? Object.fromEntries(settingsResult.value.map((item) => [item.key, item.value]))
    : {}
  cached = {
    theme: publicThemeResult.status === 'fulfilled' ? publicThemeResult.value : null,
    adminTheme: adminThemeResult.status === 'fulfilled' ? adminThemeResult.value : null,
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
