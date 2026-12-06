import { Film, Maximize2 } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useT } from '../../core/preferences'

const JUNSR_LINKS = [
  { route: '/sr-image', label: 'Image Upscaler', icon: Maximize2 },
  { route: '/sr-video', label: 'Video Upscaler', icon: Film },
] as const

export function JunSrSubNav() {
  const location = useLocation()
  const { pick } = useT()

  return (
    <nav
      aria-label={pick('Navigasi suite JunSR', 'JunSR suite navigation')}
      className="no-scrollbar -mx-1 overflow-x-auto px-1"
    >
      <div className="inline-flex min-w-max items-center rounded-md border border-white/[0.08] bg-[#111216] p-0.5">
        {JUNSR_LINKS.map((item) => {
          const active = location.pathname === item.route
          const Icon = item.icon
          return (
            <Link
              key={item.route}
              to={item.route}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded px-3 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-[32px] ${
                active
                  ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.10]'
                  : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
