import { useEffect, useState } from 'react'
import Icon from './Icon'

const REVEAL_SELECTOR = [
  '[data-reveal]',
  'main .page-hero',
  'main .content-section',
  'main .story-row',
  'main .record-card',
  'main .team-card',
  'main .media-card',
  'main .pathway',
].join(',')

const MAGNETIC_SELECTOR = [
  '.site-header .support-button',
  '.hero-actions .button--primary',
  '.hero-actions .btn--primary',
  '.hero-actions button.button--primary',
  '[data-magnetic]',
].join(',')

function clearMagnetic(element) {
  if (!element) return
  element.style.setProperty('--magnet-x', '0px')
  element.style.setProperty('--magnet-y', '0px')
  element.classList.remove('is-magnetic')
}

function clearTilt(element) {
  if (!element) return
  element.style.setProperty('--tilt-x', '0deg')
  element.style.setProperty('--tilt-y', '0deg')
  element.classList.remove('is-tilting')
}

function clearSpotlight(element) {
  if (!element) return
  element.classList.remove('has-cursor-spotlight')
  element.style.removeProperty('--spot-x')
  element.style.removeProperty('--spot-y')
}

export default function InteractionEffects() {
  const [showBackToTop, setShowBackToTop] = useState(false)

  useEffect(() => {
    const root = document.documentElement
    const header = document.querySelector('.site-header')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')
    let pointerEffectsEnabled = finePointer.matches && !reducedMotion.matches

    let scrollFrame = 0
    let pointerFrame = 0
    let latestPointerEvent = null
    let activeMagnetic = null
    let activeTilt = null
    let activeSpotlight = null

    const syncScrollState = () => {
      scrollFrame = 0
      const compact = window.scrollY > 18
      header?.classList.toggle('is-compact', compact)
      const shouldShowBackToTop = window.scrollY > 520
      setShowBackToTop((current) => (current === shouldShowBackToTop ? current : shouldShowBackToTop))
    }

    const onScroll = () => {
      if (!scrollFrame) scrollFrame = window.requestAnimationFrame(syncScrollState)
    }

    let revealObserver = null
    let mutationObserver = null

    const observeReveals = (rootNode) => {
      if (!revealObserver || !(rootNode instanceof Element)) return
      const candidates = []
      if (rootNode.matches(REVEAL_SELECTOR)) candidates.push(rootNode)
      candidates.push(...rootNode.querySelectorAll(REVEAL_SELECTOR))

      candidates.forEach((element) => {
        if (element.dataset.revealObserved === 'true') return
        element.dataset.revealObserved = 'true'
        const siblings = Array.from(element.parentElement?.children ?? [])
        const siblingIndex = Math.max(0, siblings.indexOf(element))
        element.style.setProperty('--reveal-delay', `${Math.min(siblingIndex, 3) * 55}ms`)
        element.classList.add('reveal-pending')
        revealObserver.observe(element)
      })
    }

    if (!reducedMotion.matches && 'IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-revealed')
          observer.unobserve(entry.target)
        })
      }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' })

      const main = document.querySelector('main')
      if (main) {
        observeReveals(main)
        mutationObserver = new MutationObserver((records) => {
          records.forEach((record) => {
            record.addedNodes.forEach((node) => observeReveals(node))
          })
        })
        mutationObserver.observe(main, { childList: true, subtree: true })
      }
    }

    const updatePointerEffects = () => {
      pointerFrame = 0
      const event = latestPointerEvent
      if (!event || !pointerEffectsEnabled) return

      root.style.setProperty('--cursor-x', `${event.clientX}px`)
      root.style.setProperty('--cursor-y', `${event.clientY}px`)

      const target = event.target instanceof Element ? event.target : null
      const interactive = target?.closest('a[href], button:not(:disabled), [role="button"]')
      const isInteractive = Boolean(interactive && !interactive.matches('[aria-disabled="true"]'))
      root.classList.toggle('is-cursor-hovered', isInteractive)

      const spotlight = target?.closest('.content-section--dark, .page-hero, .site-footer') ?? null
      if (spotlight !== activeSpotlight) {
        clearSpotlight(activeSpotlight)
        activeSpotlight = spotlight
      }
      if (activeSpotlight) {
        const bounds = activeSpotlight.getBoundingClientRect()
        activeSpotlight.style.setProperty('--spot-x', `${event.clientX - bounds.left}px`)
        activeSpotlight.style.setProperty('--spot-y', `${event.clientY - bounds.top}px`)
        activeSpotlight.classList.add('has-cursor-spotlight')
      }

      const magnetic = target?.closest(MAGNETIC_SELECTOR) ?? null
      if (magnetic !== activeMagnetic) {
        clearMagnetic(activeMagnetic)
        activeMagnetic = magnetic
      }
      if (activeMagnetic && !activeMagnetic.matches(':disabled, [aria-disabled="true"]')) {
        const bounds = activeMagnetic.getBoundingClientRect()
        const offsetX = ((event.clientX - bounds.left - bounds.width / 2) / Math.max(bounds.width, 1)) * 9
        const offsetY = ((event.clientY - bounds.top - bounds.height / 2) / Math.max(bounds.height, 1)) * 7
        activeMagnetic.style.setProperty('--magnet-x', `${Math.max(-7, Math.min(7, offsetX))}px`)
        activeMagnetic.style.setProperty('--magnet-y', `${Math.max(-5, Math.min(5, offsetY))}px`)
        activeMagnetic.classList.add('is-magnetic')
      } else if (activeMagnetic) {
        clearMagnetic(activeMagnetic)
        activeMagnetic = null
      }

      const tilt = target?.closest('[data-tilt]') ?? null
      if (tilt !== activeTilt) {
        clearTilt(activeTilt)
        activeTilt = tilt
      }
      if (activeTilt) {
        const bounds = activeTilt.getBoundingClientRect()
        const x = (event.clientX - bounds.left) / Math.max(bounds.width, 1)
        const y = (event.clientY - bounds.top) / Math.max(bounds.height, 1)
        const rotateY = (x - 0.5) * 6
        const rotateX = (0.5 - y) * 5
        activeTilt.style.setProperty('--tilt-x', `${rotateY.toFixed(2)}deg`)
        activeTilt.style.setProperty('--tilt-y', `${rotateX.toFixed(2)}deg`)
        activeTilt.classList.add('is-tilting')
      }
    }

    const onPointerMove = (event) => {
      if (!pointerEffectsEnabled || event.pointerType === 'touch') return
      latestPointerEvent = event
      if (!pointerFrame) pointerFrame = window.requestAnimationFrame(updatePointerEffects)
    }

    const resetPointerEffects = () => {
      latestPointerEvent = null
      root.classList.remove('is-cursor-hovered', 'is-cursor-pressed')
      clearMagnetic(activeMagnetic)
      clearTilt(activeTilt)
      clearSpotlight(activeSpotlight)
      activeMagnetic = null
      activeTilt = null
      activeSpotlight = null
    }

    const onPointerDown = (event) => {
      if (event.pointerType !== 'touch' && pointerEffectsEnabled) root.classList.add('is-cursor-pressed')
    }
    const onPointerUp = () => root.classList.remove('is-cursor-pressed')
    const onPointerLeave = (event) => {
      if (event.relatedTarget === null) resetPointerEffects()
    }
    const onMotionPreferenceChange = () => {
      pointerEffectsEnabled = finePointer.matches && !reducedMotion.matches
      root.classList.toggle('has-custom-cursor', pointerEffectsEnabled)
      if (!pointerEffectsEnabled) resetPointerEffects()
    }

    syncScrollState()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })

    document.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('pointerup', onPointerUp, { passive: true })
    document.addEventListener('pointerout', onPointerLeave)
    reducedMotion.addEventListener?.('change', onMotionPreferenceChange)
    finePointer.addEventListener?.('change', onMotionPreferenceChange)
    root.classList.toggle('has-custom-cursor', pointerEffectsEnabled)

    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('pointerup', onPointerUp)
      document.removeEventListener('pointerout', onPointerLeave)
      reducedMotion.removeEventListener?.('change', onMotionPreferenceChange)
      finePointer.removeEventListener?.('change', onMotionPreferenceChange)
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame)
      if (pointerFrame) window.cancelAnimationFrame(pointerFrame)
      mutationObserver?.disconnect()
      revealObserver?.disconnect()
      resetPointerEffects()
      root.classList.remove('has-custom-cursor')
      root.style.removeProperty('--cursor-x')
      root.style.removeProperty('--cursor-y')
      header?.classList.remove('is-compact')
    }
  }, [])

  const scrollToTop = () => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  return (
    <>
      <span className="custom-cursor" aria-hidden="true" />
      <button
        className={`back-to-top${showBackToTop ? ' is-visible' : ''}`}
        type="button"
        aria-label="Back to top"
        title="Back to top"
        aria-hidden={!showBackToTop}
        tabIndex={showBackToTop ? 0 : -1}
        disabled={!showBackToTop}
        onClick={scrollToTop}
      >
        <Icon name="arrowUp" />
      </button>
    </>
  )
}
