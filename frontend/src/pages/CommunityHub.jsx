import { useEffect, useState } from 'react'
import { getJSON, queryString } from '../api'
import { EmptyState, ErrorState, LoadingState } from '../components/AsyncState'
import Icon from '../components/Icon'
import { SupportOfferForm, VolunteerInterestForm } from '../components/Forms'
import { RecordCard, formatDate } from '../components/Records'
import { useDocumentMeta } from '../meta'

export default function CommunityHub() {
  const [search, setSearch] = useState('')
  const [data, setData] = useState({ activities: [], requests: [], opportunities: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useDocumentMeta('Community Hub | 254 Active Love', 'Activities, support requests and volunteer opportunities from 254 Active Love.')

  useEffect(() => {
    let active = true
    const timeout = window.setTimeout(() => {
      setLoading(true)
      const query = queryString({ search })
      Promise.all([
        getJSON(`activities/${query}`),
        getJSON(`support-requests/${query}`),
        getJSON(`volunteer-opportunities/${query}`),
      ])
        .then(([activities, requests, opportunities]) => {
          if (active) setData({ activities, requests, opportunities })
        })
        .catch((requestError) => { if (active) setError(requestError.message) })
        .finally(() => { if (active) setLoading(false) })
    }, 200)
    return () => { active = false; window.clearTimeout(timeout) }
  }, [search])

  return (
    <div className="page-shell">
      <header className="page-hero">
        <div className="container">
          <p className="kicker"><Icon name="involvement" /> Community Hub</p>
          <h1 className="display">See the work. Find your place in it.</h1>
          <p className="lede">Activities, support requests and ways to volunteer, gathered in one place.</p>
          <label className="hub-search">
            <span className="filter-bar__icon"><Icon name="search" /></span>
            <span className="sr-only">Search the Community Hub</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search activities, needs or opportunities…" />
          </label>
        </div>
      </header>

      {loading ? <LoadingState /> : error ? <ErrorState message={error} /> : (
        <>
          <section className="content-section">
            <div className="container">
              <div className="section-heading">
                <div><p className="kicker"><Icon name="calendar" /> Activities</p><h2 className="display">What has been happening.</h2></div>
              </div>
              {data.activities.length === 0 ? <EmptyState message="No activities to show yet." /> : (
                <div className="card-grid">
                  {data.activities.map((item) => (
                    <RecordCard key={item.id} title={item.title} meta={formatDate(item.activity_date)} summary={item.summary} badge={item.category} />
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="content-section content-section--tint">
            <div className="container">
              <div className="section-heading">
                <div><p className="kicker"><Icon name="heart" /> Support requests</p><h2 className="display">Real needs, shared openly.</h2></div>
              </div>
              {data.requests.length === 0 ? <EmptyState message="No support requests to show yet." /> : (
                <div className="card-grid">
                  {data.requests.map((item) => (
                    <RecordCard key={item.id} title={item.title} meta={item.needed_by ? `Needed by ${formatDate(item.needed_by)}` : ''} summary={item.summary} badge={item.category} />
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="content-section">
            <div className="container">
              <div className="section-heading">
                <div><p className="kicker"><Icon name="involvement" /> Volunteer opportunities</p><h2 className="display">Give your time. Share your skills.</h2></div>
              </div>
              {data.opportunities.length === 0 ? <EmptyState message="No volunteer opportunities to show yet." /> : (
                <div className="card-grid">
                  {data.opportunities.map((item) => (
                    <RecordCard key={item.id} title={item.title} meta={[item.location, item.commitment].filter(Boolean).join(' · ')} summary={item.summary} badge="Volunteer" />
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="content-section content-section--tint">
            <div className="container form-panel-grid">
              <div>
                <p className="kicker"><Icon name="involvement" /> Volunteer</p>
                <h2 className="display">Register your interest.</h2>
                <VolunteerInterestForm opportunities={data.opportunities} />
              </div>
              <div>
                <p className="kicker"><Icon name="help" /> Offer support</p>
                <h2 className="display">Respond to a need.</h2>
                <SupportOfferForm requests={data.requests} />
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
