import { useEffect } from 'react'
import { getSiteSetting } from './siteBranding'

export function useDocumentMeta(title = '', description = '', structuredData = null) {
  const organisationName = getSiteSetting('organisation_name')
  const tagline = getSiteSetting('tagline')
  const defaultTitle = [organisationName, tagline].filter(Boolean).join(' | ')
  const defaultDescription = description || ''
  const structured = structuredData ? JSON.stringify(structuredData) : ''

  useEffect(() => {
    document.title = title || defaultTitle

    let descriptionTag = document.querySelector('meta[name="description"]')
    if (!descriptionTag) {
      descriptionTag = document.createElement('meta')
      descriptionTag.setAttribute('name', 'description')
      document.head.appendChild(descriptionTag)
    }
    descriptionTag.setAttribute('content', defaultDescription)

    let jsonLd = document.getElementById('active-love-json-ld')
    if (!jsonLd) {
      jsonLd = document.createElement('script')
      jsonLd.id = 'active-love-json-ld'
      jsonLd.type = 'application/ld+json'
      document.head.appendChild(jsonLd)
    }
    jsonLd.textContent = structured || JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: organisationName,
      slogan: tagline,
      description: defaultDescription,
    })
  }, [title, defaultTitle, defaultDescription, organisationName, tagline, structured])
}
