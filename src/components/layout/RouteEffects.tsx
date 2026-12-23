import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { getLocalizedSuite, getLocalizedTool } from '../../core/i18n'
import { useT } from '../../core/preferences'
import { getSuiteById, getToolByRoute } from '../../core/registry'

const SITE_URL = 'https://juntools.vercel.app'

/**
 * Keeps title, canonical address, scroll position and keyboard focus in step with the page. Phones
 * share the canonical address, so a stale one would share the page that was opened first.
 * The build writes the same titles into the static HTML of every tool (vite.config.ts).
 */
export function RouteEffects() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const { locale, pick } = useT()
  const shownPath = useRef(pathname)

  useEffect(() => {
    const tool = getToolByRoute(pathname)
    if (tool) {
      const suite = getLocalizedSuite(getSuiteById(tool.suite), locale)
      document.title = `${getLocalizedTool(tool, locale).name} — ${suite.name} | JunTools`
    } else if (pathname === '/') {
      document.title = pick(
        'JunTools — Urus PDF, Foto, KTP & Video di HP (Gratis, Tanpa Upload)',
        'JunTools — PDFs, Photos, IDs & Videos on Your Phone (Free, No Uploads)',
      )
    } else {
      document.title = '404 — JunTools'
    }
    const url = SITE_URL + (tool?.route ?? '/')
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url)
    document.querySelector('meta[property="og:url"]')?.setAttribute('content', url)
  }, [locale, pathname, pick])

  useEffect(() => {
    if (shownPath.current === pathname) return
    shownPath.current = pathname
    // Back and Forward keep the position the browser restores
    if (navigationType !== 'POP') window.scrollTo(0, 0)
    document.getElementById('main')?.focus({ preventScroll: true })
  }, [navigationType, pathname])

  return null
}
