import { Fragment } from 'react'
import { LoadingState, ErrorState } from './AsyncState'
import HomeVisitsShowcase, { ImpactHomesSummary } from './HomeVisitsShowcase'
import TeamSection from './TeamSection'
import { getBranding, getSiteSetting } from '../siteBranding'

// Page content is managed by authorised administrators.
function TrustedHTML({ html }) {
  return <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}

export default function PageRenderer({ page, loading, error, children }) {
  if (loading) return <LoadingState label="Loading page…" />
  if (error) return <ErrorState message={error} />
  if (!page) return <ErrorState message="We couldn't find that page." />

  const isHome = page.slug === 'home'
  const brand = getBranding().brand
  // Prefer the image uploaded in Studio → Brand. Existing sites fall back to
  // the light footer version of the main logo, then to the typographic stamp.
  const heroImage = brand?.hero_image_url
    || brand?.logo_url?.replace(/\.png(\?.*)?$/, '-footer.png$1')
    || brand?.logo_url
  const heroSlogan = getSiteSetting('slogan') || 'One visit. One smile. One child at a time.'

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
        const showVisits = page.slug === 'how-we-help' && label === 'pathways'
        return (
          <Fragment key={`${section.label}-${index}`}>
            <section
              id={label === 'our team' ? 'team' : undefined}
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
                    <aside
                      className={`hero-stamp${heroImage ? ' hero-stamp--image' : ''}`}
                      aria-label="254 Active Love, Kenya"
                    >
                      {heroImage ? (
                        <>
                          <div className="hero-stamp__media">
                            <img
                              className="hero-stamp__image hero-stamp__image--backdrop"
                              src={heroImage}
                              alt=""
                              aria-hidden="true"
                              loading="eager"
                              onError={(event) => {
                                if (!brand?.logo_url) return
                                event.currentTarget.onerror = null
                                event.currentTarget.src = brand.logo_url
                              }}
                            />
                            <img
                              className="hero-stamp__image"
                              src={heroImage}
                              alt={brand?.alt_text || '254 Active Love'}
                              loading="eager"
                              onError={(event) => {
                                if (!brand?.logo_url) return
                                event.currentTarget.onerror = null
                                event.currentTarget.src = brand.logo_url
                              }}
                            />
                            <span className="hero-stamp__scrim" aria-hidden="true" />
                          </div>
                          <span className="hero-stamp__label">{heroSlogan}</span>
                        </>
                      ) : (
                        <>
                          <span className="hero-stamp__number">254</span>
                          <span className="hero-stamp__label">{heroSlogan}</span>
                        </>
                      )}
                    </aside>
                  </div>
                ) : (
                  <TrustedHTML html={section.body} />
                )}
              </div>
            </section>
            {showVisits && <HomeVisitsShowcase />}
          </Fragment>
        )
      })}
      {page.slug === 'our-impact' && <ImpactHomesSummary />}
      {children}
    </article>
  )
}
