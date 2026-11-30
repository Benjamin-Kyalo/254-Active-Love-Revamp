import { useEffect, useState } from 'react'
import { getJSON, queryString } from '../api'
import Icon from '../components/Icon'
import FilterBar from '../components/FilterBar'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState'
import { RecordCard, formatDate } from '../components/Records'
import { useDocumentMeta } from '../meta'

export default function Transparency() {
  const [allContributions, setAllContributions] = useState([])
  const [contributions, setContributions] = useState([])
  const [reports, setReports] = useState([])
  const [filters, setFilters] = useState({ search: '', type: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useDocumentMeta('Transparency Centre | 254 Active Love', 'Contributions and reports from 254 Active Love.')

  useEffect(() => {
    getJSON('contributions/').then(setAllContributions).catch(() => {})
  }, [])

  useEffect(() => {
    let active = true
    const timeout = window.setTimeout(() => {
      setLoading(true)
      const query = queryString(filters)
      Promise.all([getJSON(`contributions/${query}`), getJSON(`reports/${queryString({ search: filters.search })}`)])
        .then(([contributionData, reportData]) => {
          if (!active) return
          setContributions(contributionData)
          setReports(reportData)
        })
        .catch((requestError) => { if (active) setError(requestError.message) })
        .finally(() => { if (active) setLoading(false) })
    }, 200)
    return () => { active = false; window.clearTimeout(timeout) }
  }, [filters.search, filters.type])

  const types = [...new Set(allContributions.map((item) => item.contribution_type).filter(Boolean))].sort()

  return (
    <div className="page-shell">
      <header className="page-hero">
        <div className="container">
          <p className="kicker"><Icon name="shield" /> Transparency Centre</p>
          <h1 className="display">Every contribution deserves to be accounted for.</h1>
          <p className="lede">A clear view of the contributions and reports behind our work.</p>
        </div>
      </header>
      <section className="content-section">
        <div className="container">
          <FilterBar
            search={filters.search}
            onSearch={(search) => setFilters((current) => ({ ...current, search }))}
            selects={[
              { label: 'Type', name: 'type', value: filters.type, options: types, onChange: (type) => setFilters((current) => ({ ...current, type })) },
            ]}
            placeholder="Search contributions and reports…"
          />
          {loading ? <LoadingState /> : error ? <ErrorState message={error} /> : (
            <>
              <div className="section-heading">
                <div><p className="kicker"><Icon name="heart" /> Contributions</p><h2 className="display">Recorded support.</h2></div>
              </div>
              {contributions.length === 0 ? <EmptyState message="No contributions to show yet." /> : (
                <div className="card-grid">
                  {contributions.map((item) => (
                    <RecordCard
                      key={item.id}
                      title={item.title}
                      meta={[item.formatted_amount, formatDate(item.received_at)].filter(Boolean).join(' · ')}
                      summary={item.summary}
                      badge={item.contribution_type}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
      <section className="content-section content-section--tint">
        <div className="container">
          <div className="section-heading">
            <div><p className="kicker"><Icon name="document" /> Reports</p><h2 className="display">Documents for open review.</h2></div>
          </div>
          {loading ? <LoadingState /> : reports.length === 0 ? <EmptyState message="No reports to show yet." /> : (
            <div className="card-grid">
              {reports.map((item) => (
                <RecordCard
                  key={item.id}
                  title={item.title}
                  meta={[formatDate(item.published_at), item.period_end ? `To ${formatDate(item.period_end)}` : ''].filter(Boolean).join(' · ')}
                  summary={item.summary}
                  badge="Report"
                >
                  {item.file_url && <p><a className="text-link" href={item.file_url} target="_blank" rel="noreferrer">Open document <Icon name="external" /></a></p>}
                </RecordCard>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
