import { LoadingState, ErrorState } from './AsyncState'
import TeamSection from './TeamSection'

// Page content is managed by authorised administrators.
function TrustedHTML({ html }) {
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}

export default function PageRenderer({ page, loading, error, children }) {
  if (loading) return <LoadingState label="Loading page…" />
  if (error) return <ErrorState message={error} />
  if (!page) return <ErrorState message="We couldn't find that page." />

  const isHome = page.slug === 'home'

  return (
    <article className={`page-shell${isHome ? ' page-shell--home' : ''}`}>
      {page.sections.map((section, index) => {
        const label = String(section.label || '').toLowerCase()
        const isHero = isHome && label === 'hero'
        const variant =
          isHero || section.kind === 'dark'
            ? 'content-section--dark'
            : section.kind === 'tint' || (section.kind === 'html' && index % 2 === 1)
              ? 'content-section--tint'
              : ''
        return (
          <section
            key={`${section.label}-${index}`}
            className={`content-section ${variant}${isHero ? ' content-section--hero' : ''}`}
            aria-label={section.label || undefined}
            data-section-label={label.replace(/[^a-z0-9-]+/g, '-') || undefined}
            data-reveal="section"
          >
            <div className="container">
              {label === 'our team' ? (
                <TeamSection />
              ) : isHero ? (
                <div className="hero-composition">
                  <TrustedHTML html={section.body} />
                  <aside className="hero-stamp" aria-label="254 Active Love, Kenya">
                    <span className="hero-stamp__number">254</span>
                    <span className="hero-stamp__label">One visit. One smile. One child at a time.</span>
                  </aside>
                </div>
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
