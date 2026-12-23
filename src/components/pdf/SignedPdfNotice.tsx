import { TriangleAlert } from 'lucide-react'
import { useT } from '../../core/preferences'

/** Any re-save breaks a digital signature or e-Meterai, so say it before the original gets replaced. */
export function SignedPdfNotice() {
  const { pick } = useT()
  return (
    <p
      data-testid="signed-pdf-notice"
      className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3.5 py-3 text-xs leading-relaxed text-zinc-100"
    >
      <TriangleAlert className="mt-px h-4 w-4 shrink-0 text-amber-300" strokeWidth={1.5} aria-hidden="true" />
      <span>
        {pick(
          'PDF ini memuat tanda tangan digital atau e-Meterai. Di file hasil, tanda tangan itu tidak lagi terbaca valid saat diperiksa — simpan file aslinya.',
          'This PDF contains a digital signature or e-Meterai. It will no longer verify as valid in the new file — keep the original.',
        )}
      </span>
    </p>
  )
}
