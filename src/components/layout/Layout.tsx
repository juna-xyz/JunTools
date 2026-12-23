import { useEffect, type ReactNode } from 'react'
import { ANNOUNCER_ID } from '../../core/announce'
import { useT } from '../../core/preferences'
import { InstallPwaBanner } from '../ui/InstallPwaBanner'
import { Footer } from './Footer'
import { InAppBrowserBanner } from './InAppBrowserBanner'
import { Navbar } from './Navbar'
import { RouteEffects } from './RouteEffects'
import { UpdateBanner } from './UpdateBanner'

interface LayoutProps {
  children: ReactNode
}

/** A file dropped beside a drop zone would make the browser open it and throw away the user's work. */
function useDropGuard(): void {
  useEffect(() => {
    const guard = (event: DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'none'
    }
    window.addEventListener('dragover', guard)
    window.addEventListener('drop', guard)
    return () => {
      window.removeEventListener('dragover', guard)
      window.removeEventListener('drop', guard)
    }
  }, [])
}

export function Layout({ children }: LayoutProps) {
  const { pick } = useT()
  useDropGuard()

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-[#0A0A0C]">
      {/* Single-directional cool ambient light strictly from top-right */}
      <div aria-hidden="true" className="bg-ambient-top-right pointer-events-none fixed inset-0 z-0" />
      {/* Subtle architectural dot-grid fading seamlessly into flat #0A0A0C */}
      <div
        aria-hidden="true"
        className="bg-dot-architectural pointer-events-none fixed inset-x-0 top-14 z-0 h-[360px]"
      />
      <RouteEffects />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#F4F4F5] focus:px-4 focus:py-3 focus:text-xs focus:font-semibold focus:text-[#0A0A0C]"
      >
        {pick('Langsung ke isi', 'Skip to content')}
      </a>
      <Navbar />
      <InAppBrowserBanner />
      <UpdateBanner />
      <main id="main" tabIndex={-1} className="relative outline-none z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
      <p id={ANNOUNCER_ID} role="status" className="sr-only" />
      <InstallPwaBanner />
      <Footer />
    </div>
  )
}
