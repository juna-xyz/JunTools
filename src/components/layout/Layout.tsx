import type { ReactNode } from 'react'
import { Footer } from './Footer'
import { Navbar } from './Navbar'

interface LayoutProps {
  children: ReactNode
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-[#0A0A0C]">
      {/* Subtle architectural dot-grid fading seamlessly into flat #0A0A0C */}
      <div
        aria-hidden="true"
        className="bg-dot-architectural pointer-events-none fixed inset-x-0 top-14 z-0 h-[340px]"
      />
      <Navbar />
      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
      <Footer />
    </div>
  )
}
