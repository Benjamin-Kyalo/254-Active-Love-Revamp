export function humanLabel(value) {
  return String(value ?? '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (character) => character.toUpperCase())
}

export function normaliseChoices(choices) {
  if (!choices) return []

  if (Array.isArray(choices)) {
    return choices.flatMap((choice) => {
      if (choice === null || choice === undefined) return []
      if (Array.isArray(choice)) {
        return [{ value: String(choice[0] ?? ''), label: String(choice[1] ?? choice[0] ?? '') }]
      }
      if (typeof choice === 'object') {
        const value = choice.value ?? choice.id ?? choice.key ?? choice.name ?? ''
        return [{ value: String(value), label: String(choice.label ?? choice.name ?? value) }]
      }
      return [{ value: String(choice), label: String(choice) }]
    })
  }

  if (typeof choices === 'object') {
    return Object.entries(choices).map(([value, label]) => ({
      value: String(value),
      label: typeof label === 'object' && label !== null
        ? String(label.label ?? label.name ?? value)
        : String(label ?? value),
    }))
  }

  return []
}

export function normaliseFilters(filters) {
  if (!Array.isArray(filters)) return []
  return filters.flatMap((filter) => {
    if (filter === null || filter === undefined) return []
    if (typeof filter === 'string') {
      return [{ name: filter, label: humanLabel(filter), choices: [] }]
    }
    const name = filter.name ?? filter.key ?? filter.field
    if (!name) return []
    return [{
      name: String(name),
      label: String(filter.label ?? humanLabel(name)),
      choices: normaliseChoices(filter.choices),
    }]
  })
}

export function choiceLabel(choices, value) {
  const match = normaliseChoices(choices).find((choice) => choice.value === String(value))
  return match?.label ?? null
}

export function objectLabel(value) {
  if (!value || typeof value !== 'object') return ''
  return String(value.title ?? value.name ?? value.home_name ?? value.label ?? value.username ?? value.email ?? value.slug ?? value.id ?? '')
}

export function displayValue(value, field) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) {
    return value.length ? value.map((item) => displayValue(item, field)).join(', ') : '—'
  }
  if (typeof value === 'object' && !(value instanceof Date)) {
    return objectLabel(value) || '—'
  }
  const label = field?.choices ? choiceLabel(field.choices, value) : null
  return label ?? String(value)
}

export function recordTitle(record) {
  if (record === null || record === undefined) return 'Untitled record'
  if (typeof record !== 'object') return String(record)
  const title = record.title ?? record.name ?? record.home_name ?? record.label ?? record.subject ?? record.username ?? record.email ?? record.heading ?? record.slug
  if (title !== null && title !== undefined && String(title).trim() !== '') return String(title)
  if (record.id !== null && record.id !== undefined) return `Record #${record.id}`
  return 'Untitled record'
}

export function chipTone(value) {
  const text = String(value ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ')
  if (!text) return 'neutral'
  if (/spam|rejected|error|failed|blocked|flagged/.test(text)) return 'danger'
  if (/archived/.test(text)) return 'archived'
  if (/draft/.test(text)) return 'draft'
  if (/in progress|processing|scheduled|queued/.test(text)) return 'progress'
  if (/pending|review|awaiting|unapproved|not approved|new|open/.test(text)) return 'pending'
  if (/unpublished|inactive|disabled|hidden/.test(text)) return 'muted'
  if (/published|approved|active|complete|resolved|confirmed|verified|true|yes|live/.test(text)) return 'positive'
  if (/false|no/.test(text)) return 'muted'
  return 'neutral'
}

export function statusIcon(value) {
  const tone = chipTone(value)
  return {
    positive: 'check',
    draft: 'edit',
    pending: 'clock',
    progress: 'refresh',
    archived: 'grid',
    muted: 'lock',
    danger: 'warning',
    neutral: 'info',
  }[tone] ?? 'info'
}

export function toneClass(tone) {
  const safe = String(tone ?? '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '')
  return safe ? `studio-tone--${safe}` : ''
}

export function isStatusField(field) {
  const name = `${field?.name ?? ''} ${field?.label ?? ''}`.toLowerCase()
  return /status|state|publish|active/.test(name)
}

export function isSafeguardingField(field) {
  const name = `${field?.name ?? ''} ${field?.label ?? ''}`.toLowerCase()
  return /safeguard|approved|children_faces|consent/.test(name)
}

export function isCategoryField(field) {
  const name = `${field?.name ?? ''} ${field?.label ?? ''}`.toLowerCase()
  return /(^|[^a-z])(categor(?:y|ies)|topic|theme|type)([^a-z]|$)/.test(name)
}

export function studioFieldIcon(field, fallback = '') {
  if (!field) return fallback
  if (isSafeguardingField(field)) return 'shield'
  if (isStatusField(field)) return 'check'
  if (isCategoryField(field)) return 'tag'
  const name = String(field?.name ?? '').toLowerCase()
  if (/password|secret/.test(name)) return 'shield'
  if (field?.type === 'file' || /image|photo|logo|favicon|file/.test(name)) return 'upload'
  if (/email/.test(name)) return 'contact'
  if (/url|website|link/.test(name)) return 'link'
  if (/date|published_at|created_at|updated_at/.test(name)) return 'calendar'
  if (field?.type === 'relation') return 'link'
  if (/summary|description|message|body|notes|content/.test(name)) return 'notes'
  if (/username|user|author|name/.test(name)) return 'user'
  return fallback
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function localDateTime(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function toInputValue(type, value) {
  if (value === null || value === undefined) return ''
  if (type === 'boolean') return Boolean(value)
  if (value instanceof Date) {
    if (type === 'date') return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
    if (type === 'datetime') return localDateTime(value)
    return value.toISOString()
  }
  if (type === 'date') return String(value).slice(0, 10)
  if (type === 'datetime') return localDateTime(String(value))
  if (type === 'color') return /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value) : ''
  return String(value)
}

export function fromInputValue(type, value) {
  if (type === 'boolean') return Boolean(value)
  if (value === '' || value === null || value === undefined) return null
  if (type === 'number') {
    const number = Number(value)
    return Number.isNaN(number) ? value : number
  }
  if (type === 'datetime' && String(value).length === 16) return `${value}:00`
  return value
}

export function initialFieldValue(field) {
  if (Object.prototype.hasOwnProperty.call(field ?? {}, 'default')) return field.default
  if (Object.prototype.hasOwnProperty.call(field ?? {}, 'default_value')) return field.default_value
  if (field?.type === 'boolean') return false
  if (field?.type === 'file') return null
  if (field?.widget === 'color') return ''
  return ''
}

export function formDataValue(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (value === null || value === undefined) return ''
  return value
}

export function normaliseList(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.results)) return data.results
  return []
}

export function dashboardList(value) {
  if (Array.isArray(value)) return value
  if (Array.isArray(value?.items)) return value.items
  return []
}

export function quickActions(dashboard) {
  const raw = dashboard?.quick_actions ?? dashboard?.actions ?? []
  if (!Array.isArray(raw)) return []
  return raw.flatMap((action) => {
    if (!action) return []
    if (typeof action === 'string') return [{ label: action, to: '', url: '' }]
    const label = action.label ?? action.title ?? action.name
    if (!label) return []
    const to = action.to ?? action.path ?? ''
    const url = action.url ?? ''
    return [{ label: String(label), to: String(to), url: String(url), description: action.description ? String(action.description) : '' }]
  })
}

export function previewSummary(record) {
  const candidates = ['summary', 'description', 'message', 'body', 'notes', 'meta_description']
  for (const name of candidates) {
    const value = record?.[name]
    if (value === null || value === undefined || String(value).trim() === '') continue
    return String(value)
  }
  return 'No summary has been added yet.'
}

export function previewStatus(record) {
  const status = record?.status === null || record?.status === undefined || record?.status === ''
    ? 'Draft'
    : humanLabel(record.status)
  const approved = record?.safeguarding_approved === true
  return { status, approved, tone: approved ? chipTone(record?.status ?? 'draft') : 'warning' }
}

export function previewMeta(record, fields = []) {
  const skip = new Set(['title', 'name', 'label', 'summary', 'description', 'message', 'body', 'notes', 'meta_description'])
  return fields
    .filter((field) => field && !skip.has(field.name) && !field.read_only && field.type !== 'file')
    .map((field) => ({ label: field.label ?? humanLabel(field.name), value: displayValue(record?.[field.name], field) }))
    .filter((item) => item.value !== '—' && item.value !== '')
    .slice(0, 8)
}

const resourceIcons = {
  pages: 'page',
  'page-sections': 'grid',
  settings: 'settings',
  themes: 'palette',
  brand: 'heart',
  'media-assets': 'grid',
  activities: 'calendar',
  'home-visits': 'home',
  contributions: 'heart',
  reports: 'document',
  'field-notes': 'notes',
  'support-requests': 'help',
  'volunteer-opportunities': 'involvement',
  'team-members': 'user',
  enquiries: 'inbox',
  'newsletter-subscribers': 'contact',
  'volunteer-interests': 'involvement',
  'support-offers': 'help',
}

const groupIcons = {
  content: 'notes',
  site: 'palette',
  submissions: 'inbox',
  workspace: 'grid',
}

const actionIcons = {
  login: 'user',
  login_failed: 'warning',
  logout: 'logout',
  password_change: 'settings',
  create: 'plus',
  update: 'edit',
  delete: 'trash',
  publish: 'check',
  draft: 'edit',
  archive: 'grid',
  approve_safeguarding: 'shield',
  override: 'shield',
  activate: 'check',
  deactivate: 'close',
  in_progress: 'clock',
  resolved: 'check',
  spam: 'warning',
  upload: 'upload',
}

export function studioResourceIcon(key, fallback = 'list') {
  return resourceIcons[String(key ?? '')] || fallback
}

export function studioGroupIcon(key, fallback = 'grid') {
  return groupIcons[String(key ?? '')] || fallback
}

export function studioActionIcon(action, fallback = 'history') {
  return actionIcons[String(action ?? '')] || fallback
}

export function formatStudioDateTime(value) {
  if (!value) return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return displayValue(value)
  return new Intl.DateTimeFormat('en-KE', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

export function siteUrl() {
  if (typeof window === 'undefined') return '/'
  return `${window.location.origin}/`
}

export function resourcePath(resource) {
  return `/studio/resources/${encodeURIComponent(resource?.key ?? '')}`
}

export function recordPath(resource, id) {
  if (id === null || id === undefined || id === '') return `${resourcePath(resource)}/new`
  return `${resourcePath(resource)}/${encodeURIComponent(id)}`
}
