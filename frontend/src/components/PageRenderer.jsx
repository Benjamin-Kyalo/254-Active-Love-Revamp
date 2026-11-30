import { LoadingState, ErrorState } from './AsyncState'
import Icon, { iconForCategory } from './Icon'
import TeamSection from './TeamSection'

// Page content is managed by authorised administrators.
function TrustedHTML({ html }) {
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}

export default function PageRenderer({ page, loading, error, children }) {
  if (loading) return <LoadingState label="Loading page…" />
  if (error) return <ErrorState message={error} />
  if (!page) return <ErrorState message="We couldn't find that page." />

  return (
    <article className="page-shell">
      {page.sections.map((section, index) => {
        const variant =
          section.kind === 'dark'
            ? 'content-section--dark'
            : section.kind === 'tint' || (section.kind === 'html' && index % 2 === 1)
              ? 'content-section--tint'
              : ''
        return (
          <section key={`${section.label}-${index}`} className={`content-section ${variant}`} aria-label={section.label}>
            <div className="container">
              {section.label && String(section.label).toLowerCase() !== 'hero' && (
                <p className="badge section-badge">
                  <Icon name={iconForCategory(section.label, 'page')} /> {section.label}
                </p>
              )}
              {String(section.label || '').toLowerCase() === 'our team' ? (
                <TeamSection fallbackHtml={section.body} />
              ) : (
                <TrustedHTML html={section.body} />
              )}
            </div>
          </section>
        )
      })}
      {children}
    </article>
  )
}
