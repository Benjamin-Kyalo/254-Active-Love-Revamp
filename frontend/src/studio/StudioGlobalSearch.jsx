import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getJSON, queryString } from '../api'
import Icon from '../components/Icon'
import { normaliseList, studioResourceIcon } from './studioHelpers'

function resourceFor(manifest, key) {
  return manifest?.resources?.find((resource) => resource?.key === key) ?? null
}

export default function StudioGlobalSearch({ manifest }) {
  const navigate = useNavigate()
  const boxRef = useRef(null)
  const inputRef = useRef(null)
  const [term, setTerm] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const query = term.trim()

  useEffect(() => {
    if (query.length < 2) {
      setResults([])
      setLoading(false)
      return undefined
    }
    let active = true
    setLoading(true)
    const timer = setTimeout(() => {
      getJSON(`studio/search/${queryString({ q: query })}`)
        .then((data) => { if (active) setResults(normaliseList(data?.results)) })
        .catch(() => { if (active) setResults([]) })
        .finally(() => { if (active) setLoading(false) })
    }, 200)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query])

  useEffect(() => {
    const closeOnOutside = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutside)
    return () => document.removeEventListener('mousedown', closeOnOutside)
  }, [])

  useEffect(() => {
    const focusSearch = (event) => {
      const target = event.target
      const typing = target instanceof HTMLElement
        && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      const shortcut = (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey))
        || (event.key === '/' && !typing)
      if (!shortcut) return
      event.preventDefault()
      inputRef.current?.focus()
      setOpen(true)
    }
    document.addEventListener('keydown', focusSearch)
    return () => document.removeEventListener('keydown', focusSearch)
  }, [])

  useEffect(() => {
    setActiveIndex(-1)
  }, [query, open])

  const quickLinks = useMemo(() => {
    const media = resourceFor(manifest, 'media-assets')
    const themes = resourceFor(manifest, 'themes')
    const canUpload = media?.allowedMethods?.includes('POST')
    const canAppearance = themes?.allowedMethods?.includes('POST')
    return [
      canUpload && {
        label: 'Upload media',
        description: 'Add images, PDFs or video from this computer',
        to: '/studio/upload',
        icon: 'upload',
        keywords: 'upload files image video pdf media',
      },
      media && {
        label: 'Media library',
        description: 'Review, approve and publish website media',
        to: '/studio/resources/media-assets',
        icon: 'image',
        keywords: 'media library images files assets',
      },
      resourceFor(manifest, 'pages') && {
        label: 'Pages',
        description: 'Edit the website page copy and sections',
        to: '/studio/resources/pages',
        icon: 'page',
        keywords: 'pages content website copy',
      },
      resourceFor(manifest, 'field-notes') && {
        label: 'Field Notes',
        description: 'Stories and updates from the work',
        to: '/studio/resources/field-notes',
        icon: 'notes',
        keywords: 'field notes stories news content',
      },
      resourceFor(manifest, 'team-members') && {
        label: 'Team members',
        description: 'People profiles and published leadership',
        to: '/studio/resources/team-members',
        icon: 'user',
        keywords: 'team people users profiles staff',
      },
      canAppearance && {
        label: 'Appearance',
        description: 'Preview and apply studio themes',
        to: '/studio/appearance',
        icon: 'palette',
        keywords: 'appearance theme colours colors palette design',
      },
      resourceFor(manifest, 'settings') && {
        label: 'Site settings',
        description: 'Contact details, links and public information',
        to: '/studio/resources/settings',
        icon: 'settings',
        keywords: 'settings configuration contact website',
      },
      {
        label: 'My account',
        description: 'Password and studio access details',
        to: '/studio/account',
        icon: 'lock',
        keywords: 'account password security user',
      },
    ].filter(Boolean)
  }, [manifest])

  const quickMatches = useMemo(() => {
    if (!query) return quickLinks.slice(0, 6)
    const needle = query.toLowerCase()
    return quickLinks.filter((link) => (
      `${link.label} ${link.description} ${link.keywords}`.toLowerCase().includes(needle)
    ))
  }, [quickLinks, query])

  const groups = useMemo(() => {
    const order = []
    const grouped = {}
    results.forEach((result) => {
      const key = result.resourceLabel || 'Results'
      if (!grouped[key]) {
        grouped[key] = []
        order.push(key)
      }
      grouped[key].push(result)
    })
    return order.map((key) => ({ key, items: grouped[key] }))
  }, [results])

  const flatResults = useMemo(() => groups.flatMap((group) => group.items), [groups])
  const items = useMemo(() => [
    ...quickMatches.map((link) => ({ ...link, type: 'link', key: `link-${link.to}` })),
    ...(query.length >= 2
      ? flatResults.map((result) => ({
        ...result,
        type: 'result',
        key: `result-${result.resourceKey}-${result.id}`,
      }))
      : []),
  ], [quickMatches, flatResults, query])

  const close = () => {
    setOpen(false)
    setActiveIndex(-1)
  }

  const chooseResult = (result) => {
    setTerm('')
    setResults([])
    close()
    navigate(result.resourceKey === 'themes' ? `/studio/appearance?theme=${result.id}` : result.to)
  }

  const chooseLink = (link) => {
    setTerm('')
    setResults([])
    close()
    navigate(link.to)
  }

  const chooseItem = (item) => {
    if (!item) return
    if (item.type === 'link') chooseLink(item)
    else chooseResult(item)
  }

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      close()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      if (!items.length) return
      setActiveIndex((current) => {
        if (event.key === 'ArrowDown') return current < items.length - 1 ? current + 1 : 0
        return current > 0 ? current - 1 : items.length - 1
      })
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      chooseItem(items[activeIndex] ?? items[0])
    }
  }

  const showDropdown = open
  const hasSearchResults = query.length >= 2

  return (
    <div className="studio-global-search" ref={boxRef}>
      <label className="studio-sr-only" htmlFor="studio-global-search">Search all studio content</label>
      <span className="studio-global-search__icon"><Icon name="search" /></span>
      <input
        ref={inputRef}
        id="studio-global-search"
        type="search"
        value={term}
        placeholder="Search pages, media, people…"
        autoComplete="off"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls="studio-global-search-results"
        aria-autocomplete="list"
        aria-activedescendant={activeIndex >= 0 ? `studio-search-item-${activeIndex}` : undefined}
        onChange={(event) => {
          setTerm(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
      />
      {term ? (
        <button
          className="studio-global-search__clear"
          type="button"
          aria-label="Clear search"
          onClick={() => { setTerm(''); setResults([]); close(); inputRef.current?.focus() }}
        >
          <Icon name="close" />
        </button>
      ) : (
        <kbd className="studio-global-search__shortcut">Ctrl K</kbd>
      )}

      {showDropdown && (
        <div className="studio-global-search__panel" id="studio-global-search-results" role="listbox" aria-label="Search results">
          {!hasSearchResults && (
            <p className="studio-global-search__hint">
              <Icon name="sparkle" /> Search every managed record, or jump straight to a workspace area.
            </p>
          )}

          {quickMatches.length > 0 && (
            <div className="studio-global-search__group">
              <p className="studio-global-search__group-label"><Icon name="arrowRight" /> Jump to</p>
              {quickMatches.map((link) => {
                const index = items.findIndex((item) => item.type === 'link' && item.to === link.to)
                return (
                  <button
                    className={`studio-global-search__result studio-global-search__result--link${activeIndex === index ? ' is-active' : ''}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === index}
                    id={`studio-search-item-${index}`}
                    key={link.to}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => chooseLink(link)}
                  >
                    <span className="studio-global-search__result-icon"><Icon name={link.icon} /></span>
                    <span className="studio-global-search__result-content">
                      <span className="studio-global-search__result-title">{link.label}</span>
                      <span className="studio-global-search__result-subtitle">{link.description}</span>
                    </span>
                    <Icon name="arrowRight" className="studio-global-search__result-go" />
                  </button>
                )
              })}
            </div>
          )}

          {hasSearchResults && loading && <p className="studio-global-search__message"><span className="studio-spinner" /> Searching every studio record…</p>}
          {hasSearchResults && !loading && groups.length === 0 && quickMatches.length === 0 && (
            <p className="studio-global-search__message">No matches for “{query}”. Try a shorter word or a different spelling.</p>
          )}
          {hasSearchResults && !loading && groups.map((group) => (
            <div className="studio-global-search__group" key={group.key}>
              <p className="studio-global-search__group-label">
                <Icon name={studioResourceIcon(group.items?.[0]?.resourceKey)} /> {group.key}
              </p>
              {group.items.map((result) => {
                const index = items.findIndex((item) => item.type === 'result' && item.key === `result-${result.resourceKey}-${result.id}`)
                return (
                  <button
                    className={`studio-global-search__result${activeIndex === index ? ' is-active' : ''}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === index}
                    id={`studio-search-item-${index}`}
                    key={`${result.resourceKey}-${result.id}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => chooseResult(result)}
                  >
                    <span className="studio-global-search__result-icon">
                      <Icon name={studioResourceIcon(result.resourceKey)} />
                    </span>
                    <span className="studio-global-search__result-content">
                      <span className="studio-global-search__result-title">{result.title}</span>
                      {result.subtitle && <span className="studio-global-search__result-subtitle">{result.subtitle}</span>}
                    </span>
                    <Icon name="arrowRight" className="studio-global-search__result-go" />
                  </button>
                )
              })}
            </div>
          ))}

          <div className="studio-global-search__footer">
            <span><kbd>↑</kbd><kbd>↓</kbd> to move</span>
            <span><kbd>Enter</kbd> to open</span>
            <span><kbd>Esc</kbd> to close</span>
          </div>
        </div>
      )}
    </div>
  )
}
