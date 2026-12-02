import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { GlassCard } from '../components/ui/GlassCard'

export function NotFoundPage() {
  useEffect(() => {
    document.title = 'Halaman Tidak Ditemukan — JunTools'
  }, [])

  return (
    <div className="flex min-h-[55vh] items-center justify-center py-12">
      <GlassCard variant="glass" className="max-w-md space-y-4 p-8 text-center">
        <p className="font-mono text-xs font-semibold tracking-widest text-[#38BDF8] uppercase">
          404 · Rute Tidak Tersedia
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-50">
          Halaman tidak ditemukan
        </h1>
        <p className="text-sm text-slate-400">
          Utilitas yang Anda cari mungkin belum dirilis atau alamat URL tidak sesuai.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali ke Katalog JunTools</span>
          </Link>
        </div>
      </GlassCard>
    </div>
  )
}
