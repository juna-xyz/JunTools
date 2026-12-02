import { useEffect, useRef } from 'react'

/**
 * Listens for global clipboard paste (`Ctrl+V` / `Cmd+V`) containing image files.
 * Leaves plain text pasting untouched when the user is editing text inputs.
 */
export function useClipboardPaste(onFilesPasted: (files: File[]) => void, enabled: boolean = true) {
  const callbackRef = useRef(onFilesPasted)

  useEffect(() => {
    callbackRef.current = onFilesPasted
  }, [onFilesPasted])

  useEffect(() => {
    if (!enabled) return

    const handlePaste = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData
      if (!clipboard) return

      const extracted: File[] = []
      const now = Date.now()

      if (clipboard.items && clipboard.items.length > 0) {
        let counter = 1
        for (const item of Array.from(clipboard.items)) {
          if (item.kind !== 'file') continue
          const file = item.getAsFile()
          if (!file) continue

          if (!file.name || file.name === 'image.png' || file.name === 'image.jpg') {
            const ext = file.type === 'image/jpeg' ? 'jpg' : 'png'
            const namedFile = new File([file], `clipboard-${now}-${counter}.${ext}`, {
              type: file.type || 'image/png',
              lastModified: now,
            })
            extracted.push(namedFile)
            counter += 1
          } else {
            extracted.push(file)
          }
        }
      } else if (clipboard.files && clipboard.files.length > 0) {
        extracted.push(...Array.from(clipboard.files))
      }

      if (extracted.length > 0) {
        event.preventDefault()
        callbackRef.current(extracted)
      }
    }

    window.addEventListener('paste', handlePaste)
    return () => {
      window.removeEventListener('paste', handlePaste)
    }
  }, [enabled])
}
