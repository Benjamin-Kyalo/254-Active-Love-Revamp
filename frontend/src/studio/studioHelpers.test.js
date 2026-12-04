import { describe, expect, it } from 'vitest'
import { iconForCategory } from '../components/Icon'
import {
  chipTone,
  displayValue,
  formDataValue,
  fromInputValue,
  initialFieldValue,
  isCategoryField,
  normaliseChoices,
  normaliseFilters,
  previewMeta,
  previewStatus,
  previewSummary,
  quickActions,
  recordPath,
  recordTitle,
  resourcePath,
  studioFieldIcon,
  toInputValue,
} from './studioHelpers'

describe('choice and filter helpers', () => {
  it('normalises choice arrays and maps', () => {
    expect(normaliseChoices(['draft', 'published'])).toEqual([
      { value: 'draft', label: 'draft' },
      { value: 'published', label: 'published' },
    ])
    expect(normaliseChoices([['1', 'One']])).toEqual([{ value: '1', label: 'One' }])
    expect(normaliseChoices({ published: 'Published' })).toEqual([{ value: 'published', label: 'Published' }])
  })

  it('normalises string and object filter definitions', () => {
    const filters = normaliseFilters(['status', { name: 'published', label: 'Published', choices: [['1', 'Yes']] }])
    expect(filters.map((filter) => filter.name)).toEqual(['status', 'published'])
    expect(filters[0].label).toBe('Status')
    expect(filters[1].choices).toEqual([{ value: '1', label: 'Yes' }])
  })
})

describe('format helpers', () => {
  it('formats booleans, choices and empty values', () => {
    expect(displayValue(true)).toBe('Yes')
    expect(displayValue(false)).toBe('No')
    expect(displayValue(null)).toBe('—')
    expect(displayValue('published', { choices: [['published', 'Published']] })).toBe('Published')
  })

  it('builds a title from common record fields', () => {
    expect(recordTitle({ id: 4, title: 'Home' })).toBe('Home')
    expect(recordTitle({ id: 5, home_name: 'Dream Children’s Home' })).toBe('Dream Children’s Home')
    expect(recordTitle({ id: 9 })).toBe('Record #9')
    expect(recordTitle('Text record')).toBe('Text record')
  })

  it('assigns chip tones from status values', () => {
    expect(chipTone('published')).toBe('positive')
    expect(chipTone(true)).toBe('positive')
    expect(chipTone('draft')).toBe('draft')
    expect(chipTone('pending review')).toBe('pending')
    expect(chipTone('in progress')).toBe('progress')
    expect(chipTone('archived')).toBe('archived')
    expect(chipTone('inactive')).toBe('muted')
    expect(chipTone('spam')).toBe('danger')
    expect(chipTone('')).toBe('neutral')
  })

  it('maps categories and studio fields to local icons', () => {
    expect(iconForCategory('Community outreach')).toBe('involvement')
    expect(iconForCategory('Unknown category')).toBe('tag')
    expect(isCategoryField({ name: 'category', label: 'Category' })).toBe(true)
    expect(isCategoryField({ name: 'status' })).toBe(false)
    expect(studioFieldIcon({ name: 'safeguarding_approved', type: 'boolean' })).toBe('shield')
    expect(studioFieldIcon({ name: 'category', type: 'select' })).toBe('tag')
    expect(studioFieldIcon({ name: 'password', type: 'password' })).toBe('shield')
    expect(studioFieldIcon({ name: 'username', type: 'text' })).toBe('user')
    expect(studioFieldIcon({ name: 'username', type: 'text' }, 'list')).toBe('user')
    expect(studioFieldIcon({ name: 'slug', type: 'text' }, 'list')).toBe('list')
  })

  it('converts input values for date, datetime and colour fields', () => {
    expect(toInputValue('date', '2026-01-01T10:00:00Z')).toBe('2026-01-01')
    expect(toInputValue('datetime', '2026-01-02T03:04:05')).toMatch(/^2026-01-02T\d{2}:\d{2}$/)
    expect(toInputValue('color', '#213f36')).toBe('#213f36')
    expect(toInputValue('color', 'not-a-colour')).toBe('')
  })

  it('converts submitted values and FormData values', () => {
    expect(fromInputValue('boolean', 'on')).toBe(true)
    expect(fromInputValue('number', '12')).toBe(12)
    expect(fromInputValue('datetime', '2026-01-02T03:04')).toBe('2026-01-02T03:04:00')
    expect(formDataValue(false)).toBe('false')
    expect(formDataValue(null)).toBe('')
  })

  it('provides safe initial values for common field types', () => {
    expect(initialFieldValue({ type: 'boolean' })).toBe(false)
    expect(initialFieldValue({ type: 'file' })).toBe(null)
    expect(initialFieldValue({ type: 'text' })).toBe('')
    expect(initialFieldValue({ type: 'text', default: 'Hello' })).toBe('Hello')
  })

  it('builds a preview summary from the first meaningful field', () => {
    expect(previewSummary({ summary: 'Field update' })).toBe('Field update')
    expect(previewSummary({ description: 'Team role' })).toBe('Team role')
    expect(previewSummary({ title: 'No summary' })).toBe('No summary has been added yet.')
  })

  it('reports preview publication state without implying approval', () => {
    expect(previewStatus({ status: 'published', safeguarding_approved: true })).toEqual({
      status: 'Published', approved: true, tone: 'positive',
    })
    expect(previewStatus({ status: 'published', safeguarding_approved: false }).tone).toBe('warning')
    expect(previewStatus({}).status).toBe('Draft')
  })

  it('filters preview metadata to useful editable fields', () => {
    const fields = [
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'category', label: 'Category', type: 'text' },
      { name: 'photo', label: 'Photo', type: 'file' },
      { name: 'id', label: 'ID', type: 'number', read_only: true },
    ]
    expect(previewMeta({ title: 'Note', category: 'visit', photo: null, id: 4 }, fields)).toEqual([
      { label: 'Category', value: 'visit' },
    ])
  })
})

describe('navigation helpers', () => {
  it('builds list and record paths from a manifest resource', () => {
    const resource = { key: 'media-assets' }
    expect(resourcePath(resource)).toBe('/studio/resources/media-assets')
    expect(recordPath(resource, '')).toBe('/studio/resources/media-assets/new')
    expect(recordPath(resource, 12)).toBe('/studio/resources/media-assets/12')
  })

  it('uses server-provided quick actions', () => {
    const actions = quickActions({
      quick_actions: [
        { label: 'Review queue', to: '/studio/resources/reports' },
        { label: 'Storage docs', url: 'https://example.test/docs' },
      ],
    })
    expect(actions).toEqual([
      { label: 'Review queue', to: '/studio/resources/reports', url: '', description: '' },
      { label: 'Storage docs', to: '', url: 'https://example.test/docs', description: '' },
    ])
  })
})
