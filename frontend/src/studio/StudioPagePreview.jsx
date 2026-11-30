import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getJSON } from '../api'
import Icon from '../components/Icon'
import StudioChip from './StudioChip'
import { StudioError, StudioLoading, StudioPageHeader } from './StudioState'
import { normaliseList, previewStatus, recordTitle } from './studioHelpers'

function TrustedHTML({ html }) {
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}

function sectionVariant(kind, index) {
  if (kind === 'dark') return 'content-section--dark'
  if (kind === 'tint' || (kind === 'html' && index % 2 === 1)) return 'content-section--tint'
  return ''
}

export default function StudioPagePreview() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [pages, setPages] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    getJSON(`studio/preview/${encodeURIComponent(slug)}/`)
      .then((result) => { if (active) setData(result) })
      .catch((requestError) => { if (active) setError(requestError) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [slug])

  useEffect(() => {
    let active = true
    getJSON('studio/pages/')
      .then((result) => { if (active) setPages(normaliseList(result)) })
      .catch(() => { if (active) setPages([]) })
    return () => { active = false }
  }, [])

  if (loading) return <StudioLoading label="Loading preview…" />
  if (error) return <StudioError message={error.message} />

  const page = data?.page
  const team = Array.isArray(data?.team) ? data.team : []
  const sections = team.length
    ? (page?.sections ?? []).filter((section) => String(section.label || '').toLowerCase() !== 'our team')
    : page?.sections ?? []
  const pageStatus = previewStatus(page)

  return (
    <div className="studio-page">
      <StudioPageHeader
        eyebrow="Studio preview"
        title={`Preview: ${page?.title ?? 'Page'}`}
        description="Draft and unapproved content is visible here for review only."
        icon="page"
        actions={
          <Link className="studio-btn studio-btn--secondary studio-btn--sm" to="/studio/resources/pages">
            <Icon name="arrowLeft" /> Back to Pages
          </Link>
        }
      />

      <div className="studio-notice studio-notice--soft">
        <span className="studio-notice__icon"><Icon name="info" /></span>
        <div>
          <strong>Preview mode</strong>
          <p>This is not the public website. Nothing changes here until you publish the page and its related records.</p>
        </div>
      </div>

      <section className="studio-card" aria-label="Choose a page to preview">
        <div className="studio-card__body studio-preview-picker">
          <label className="studio-field__label" htmlFor="studio-preview-page"><Icon name="page" /> Page</label>
          <select
            id="studio-preview-page"
            className="studio-field__control"
            value={slug}
            onChange={(event) => navigate(`/studio/preview/${event.target.value}`)}
          >
            {pages.map((item) => (
              <option key={item.id} value={item.slug}>{recordTitle(item)}</option>
            ))}
          </select>
          <div className="studio-preview__badges">
            <StudioChip label={pageStatus.status} tone={pageStatus.tone} icon={pageStatus.approved ? 'check' : 'edit'} />
            <StudioChip
              label={pageStatus.approved ? 'Safeguarding approved' : 'Safeguarding review'}
              tone={pageStatus.approved ? 'positive' : 'warning'}
              icon="shield"
            />
          </div>
        </div>
      </section>

      <article className="studio-page-preview">
        {sections.map((section, index) => (
          <section
            key={`${section.label}-${index}`}
            className={`content-section ${sectionVariant(section.kind, index)}`}
            aria-label={section.label}
          >
            <div className="container">
              <TrustedHTML html={section.body} />
            </div>
          </section>
        ))}

        {team.length > 0 && (
          <section className="content-section content-section--tint" aria-label="Our team">
            <div className="container">
              <div className="prose">
                <p className="kicker">Our team</p>
                <h2 className="display">The people behind the work.</h2>
                <div className="team-grid">
                  {team.map((member) => {
                    const memberStatus = previewStatus(member)
                    return (
                      <article className="team-card studio-preview__team-card" key={member.id}>
                        {member.photo_url ? (
                          <img src={member.photo_url} alt={member.photo_alt || member.name} loading="lazy" />
                        ) : null}
                        <div className="team-card__body">
                          <div className="studio-preview__badges">
                            <StudioChip label={memberStatus.status} tone={memberStatus.tone} icon={member.is_active ? 'check' : 'edit'} />
                            {!member.is_active && <StudioChip label="Inactive" tone="warning" icon="close" />}
                          </div>
                          {member.role && <p className="team-card__role">{member.role}</p>}
                          <h3>{member.name}</h3>
                          {member.description && <p>{member.description}</p>}
                        </div>
                      </article>
                    )
                  })}
                </div>
              </div>
            </div>
          </section>
        )}
      </article>
    </div>
  )
}
