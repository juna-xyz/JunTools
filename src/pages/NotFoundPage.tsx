import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { useT } from '../core/preferences'

export function NotFoundPage() {
  const { pick } = useT()

  useEffect(() => {
    document.title = '404 — JunTools'
  }, [])

  return (
    <div className="flex min-h-[50vh] items-center justify-center py-12">
      <div className="surface-panel max-w-sm space-y-4 rounded-lg p-6 text-center">
        <p className="font-mono text-xs text-[#71717A]">404</p>
        <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F5]">
          {pick('Halaman tidak ditemukan', 'Page not found')}
        </h1>
        <p className="text-xs leading-relaxed text-[#A1A1AA]">
          {pick(
            'Utilitas yang Anda cari belum tersedia atau alamat URL tidak sesuai.',
            'The utility you requested is not available or the URL is incorrect.',
          )}
        </p>
        <div className="pt-1">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 py-2 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white sm:min-h-[34px] sm:px-3.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>{pick('Kembali ke Katalog', 'Back to Catalog')}</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
