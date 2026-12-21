import { useMemo } from 'react'
import { sanitizeFilename } from '../../core/filename'
import { useAutoTimestamp } from '../../core/preferences'

/** Final download filename, honouring the global "Auto Tanggal & Jam" toggle like other tools. */
export function useOutputName(
  baseName: string,
  fallbackBase: string,
  extension: string,
  completedAt: number | null,
): string {
  const { autoTimestamp } = useAutoTimestamp()
  return useMemo(
    () =>
      sanitizeFilename(baseName || fallbackBase, extension, {
        fallbackBase,
        includeTimestamp: autoTimestamp,
        timestampDate: completedAt ? new Date(completedAt) : undefined,
      }),
    [autoTimestamp, baseName, completedAt, extension, fallbackBase],
  )
}
