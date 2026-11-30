import { useEffect } from 'react'

const DEFAULT_TITLE = '254 Active Love | Love in Action'
const DEFAULT_DESCRIPTION =
  '254 Active Love is a Kenyan community-based organisation supporting children’s homes through compassion, practical support and community involvement.'

export function useDocumentMeta(title = DEFAULT_TITLE, description = DEFAULT_DESCRIPTION) {
  useEffect(() => {
    document.title = title || DEFAULT_TITLE

    let descriptionTag = document.querySelector('meta[name="description"]')
    if (!descriptionTag) {
      descriptionTag = document.createElement('meta')
      descriptionTag.setAttribute('name', 'description')
      document.head.appendChild(descriptionTag)
    }
    descriptionTag.setAttribute('content', description || DEFAULT_DESCRIPTION)

    let jsonLd = document.getElementById('active-love-json-ld')
    if (!jsonLd) {
      jsonLd = document.createElement('script')
      jsonLd.id = 'active-love-json-ld'
      jsonLd.type = 'application/ld+json'
      document.head.appendChild(jsonLd)
    }
    jsonLd.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: '254 Active Love',
      slogan: 'Love is more than a feeling. It shows up.',
      description: DEFAULT_DESCRIPTION,
    })
  }, [title, description])
}
