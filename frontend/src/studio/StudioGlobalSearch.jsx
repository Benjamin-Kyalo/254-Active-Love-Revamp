import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getJSON, queryString } from '../api'
import Icon from '../components/Icon'
import { normaliseList, studioResourceIcon } from './studioHelpers'

export default function StudioGlobalSearch() {
  const navigate = useNavigate()
  const boxRef = useRef(null)
  const [term, setTerm] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const query = term.trim()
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
  }, [term])

  useEffect(() => {
    const closeOnOutside = (event) => {
      if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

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

  const choose = (result) => {
    setOpen(false)
    setTerm('')
    setResults([])
    navigate(result.to)
  }

  const showDropdown = open && term.trim().length >= 2

  return (
    <div className="studio-global-search" ref={boxRef}>
      <label className="studio-sr-only" htmlFor="studio-global-search">Search all studio content</label>
      <span className="studio-global-search__icon"><Icon name="search" /></span>
      <input
        id="studio-global-search"
        type="search"
        value={term}
        placeholder="Search all content…"
        autoComplete="off"
        onChange={(event) => {
          setTerm(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
      />
      {term && (
        <button
          className="studio-global-search__clear"
          type="button"
          aria-label="Clear search"
          onClick={() => { setTerm(''); setResults([]); setOpen(false) }}
        >
          <Icon name="close" />
        </button>
      )}

      {showDropdown && (
        <div className="studio-global-search__panel" role="listbox" aria-label="Search results">
          {loading && <p className="studio-global-search__message">Searching…</p>}
          {!loading && groups.length === 0 && (
            <p className="studio-global-search__message">No matches for “{term.trim()}”.</p>
          )}
          {!loading && groups.map((group) => (
            <div className="studio-global-search__group" key={group.key}>
              <p className="studio-global-search__group-label">
                <Icon name={studioResourceIcon(group.items?.[0]?.resourceKey)} /> {group.key}
              </p>
              {group.items.map((result) => (
                <button
                  className="studio-global-search__result"
                  type="button"
                  role="option"
                  aria-selected="false"
                  key={`${result.resourceKey}-${result.id}`}
                  onClick={() => choose(result)}
                >
                  <span className="studio-global-search__result-icon">
                    <Icon name={studioResourceIcon(result.resourceKey)} />
                  </span>
                  <span className="studio-global-search__result-content">
                    <span className="studio-global-search__result-title">{result.title}</span>
                    {result.subtitle && <span className="studio-global-search__result-subtitle">{result.subtitle}</span>}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
