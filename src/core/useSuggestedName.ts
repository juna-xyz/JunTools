import { useCallback, useState } from 'react'

/**
 * An editable file name that follows `suggested` (the input file, the mode, the language) until the
 * user types one. From then on it only changes when the user edits it or starts over (`resetName`).
 */
export function useSuggestedName(suggested: string) {
  const [typedName, setTypedName] = useState<string | null>(null)
  const resetName = useCallback(() => setTypedName(null), [])
  return { name: typedName ?? suggested, typedName, setName: setTypedName, resetName }
}
