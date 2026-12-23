import { useT } from '../../../core/preferences'

interface PathNoticeProps {
  testId: string
  message: string
  paths: readonly string[]
}

const MAX_LISTED_PATHS = 20

/** Names what was left out, so no file goes missing from the archive unnoticed. */
export function PathNotice({ testId, message, paths }: PathNoticeProps) {
  const { pick } = useT()
  const hiddenCount = paths.length - MAX_LISTED_PATHS

  return (
    <div
      role="status"
      data-testid={testId}
      className="rounded-md border border-amber-500/20 bg-[#17191F] px-3 py-2 text-xs text-[#A1A1AA]"
    >
      <p className="font-medium text-amber-300">{message}</p>
      {paths.length > 0 && (
        <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
          {paths.slice(0, MAX_LISTED_PATHS).map((path, index) => (
            <li key={index} title={path} className="truncate">
              {path}
            </li>
          ))}
          {hiddenCount > 0 && <li>{pick(`+${hiddenCount} lainnya`, `+${hiddenCount} more`)}</li>}
        </ul>
      )}
    </div>
  )
}
