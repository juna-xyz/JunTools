import type { ReactNode } from 'react'
import { InstallPwaBanner } from '../ui/InstallPwaBanner'
import { Footer } from './Footer'
import { InAppBrowserBanner } from './InAppBrowserBanner'
import { Navbar } from './Navbar'
import { UpdateBanner } from './UpdateBanner'

interface LayoutProps {
  children: ReactNode
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-[#0A0A0C]">
      {/* Single-directional cool ambient light strictly from top-right */}
      <div aria-hidden="true" className="bg-ambient-top-right pointer-events-none fixed inset-0 z-0" />
      {/* Subtle architectural dot-grid fading seamlessly into flat #0A0A0C */}
      <div
        aria-hidden="true"
        className="bg-dot-architectural pointer-events-none fixed inset-x-0 top-14 z-0 h-[360px]"
      />
      <Navbar />
      <InAppBrowserBanner />
      <UpdateBanner />
      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
      <InstallPwaBanner />
      <Footer />
    </div>
  )
}
