import { Share2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { canShareBlobFile, shareBlobFile } from '../../core/download'
import { useT } from '../../core/preferences'

interface ShareFileButtonProps {
  blob: Blob
  fileName: string
  title?: string
  label?: string
  compact?: boolean
  id?: string
}

/**
 * Progressive-enhancement native Share / Save button backed by Web Share API Level 2.
 * Renders strictly when `navigator.canShare({ files: [file] })` is supported by the browser
 * (e.g. iOS Safari & Android Chrome) so users can save directly to Photos/Files or share to WhatsApp.
 */
export function ShareFileButton({
  blob,
  fileName,
  title,
  label,
  compact = false,
  id,
}: ShareFileButtonProps) {
  const { pick } = useT()
  const [isSharing, setIsSharing] = useState(false)
  const resolvedLabel = label ?? pick('Bagikan / Simpan', 'Share / Save')

  const canShare = useMemo(() => canShareBlobFile(blob, fileName), [blob, fileName])

  if (!canShare) {
    return null
  }

  const handleShare = async () => {
    if (isSharing) return
    setIsSharing(true)
    try {
      await shareBlobFile(blob, fileName, title)
    } finally {
      setIsSharing(false)
    }
  }

  return (
    <button
      type="button"
      id={id}
      data-testid="share-file-btn"
      disabled={isSharing}
      onClick={() => void handleShare()}
      aria-label={`${resolvedLabel} ${fileName}`}
      className={
        compact
          ? 'inline-flex min-h-[44px] items-center justify-center gap-1 rounded-md border border-white/[0.12] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:opacity-50 sm:min-h-[32px] sm:px-2.5'
          : 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-[#17191F] px-3.5 text-xs font-medium text-[#F4F4F5] transition-colors hover:border-white/[0.24] disabled:opacity-50 sm:min-h-[36px]'
      }
    >
      <Share2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span>{resolvedLabel}</span>
    </button>
  )
}
