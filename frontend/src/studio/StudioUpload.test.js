import { describe, expect, it } from 'vitest'
import { formatFileSize, titleFromFile, validateUploadFile } from './StudioUpload'

describe('studio media upload helpers', () => {
  it('builds a friendly title from a file name', () => {
    expect(titleFromFile({ name: 'community_day-photo_2026.png' })).toBe('Community day photo 2026')
  })

  it('accepts supported images, videos and documents within the size limit', () => {
    expect(validateUploadFile({ name: 'photo.webp', size: 1024 })).toBe('')
    expect(validateUploadFile({ name: 'clip.mp4', size: 1024 })).toBe('')
    expect(validateUploadFile({ name: 'consent-form.pdf', size: 1024 })).toBe('')
  })

  it('rejects unsupported, empty and oversized files', () => {
    expect(validateUploadFile({ name: 'notes.txt', size: 1024 })).toMatch(/JPG, PNG, WebP, PDF or MP4/)
    expect(validateUploadFile({ name: 'photo.png', size: 0 })).toMatch(/empty/)
    expect(validateUploadFile({ name: 'photo.png', size: 21 * 1024 * 1024 })).toMatch(/20 MB/)
  })

  it('requires a file', () => {
    expect(validateUploadFile(null)).toMatch(/Choose a file/)
  })

  it('formats file sizes for the upload queue', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(2048)).toBe('2 KB')
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.0 MB')
    expect(formatFileSize(12 * 1024 * 1024)).toBe('12 MB')
  })
})
