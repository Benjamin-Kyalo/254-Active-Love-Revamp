import { describe, expect, it } from 'vitest'
import { withAlpha } from './siteBranding'

describe('withAlpha', () => {
  it('converts a brand hex colour into an rgba value', () => {
    expect(withAlpha('#213F36', 0.16)).toBe('rgba(33, 63, 54, 0.16)')
  })

  it('supports lowercase hex values', () => {
    expect(withAlpha('#4a6b55', 0.5)).toBe('rgba(74, 107, 85, 0.5)')
  })
})
