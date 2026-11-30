import { describe, expect, it } from 'vitest'
import { formatDate } from './Records'

describe('formatDate', () => {
  it('formats date-only API values', () => {
    expect(formatDate('2026-01-01')).toMatch(/1 Jan 2026/)
  })

  it('formats ISO timestamps already containing a time', () => {
    expect(formatDate('2026-01-01T00:00:00Z')).toMatch(/1 Jan 2026/)
  })

  it('returns an empty value unchanged', () => {
    expect(formatDate('')).toBe('')
  })
})
