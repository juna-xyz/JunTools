import { useEffect, useRef } from 'react'

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/**
 * Listens for global clipboard paste (`⌘V` on macOS / `Ctrl+V` on Windows & Linux)
 * containing image files. Leaves plain text pasting untouched in editable fields.
 */
export function useClipboardPaste(onFilesPasted: (files: File[]) => void, enabled: boolean = true) {
  const callbackRef = useRef(onFilesPasted)

  useEffect(() => {
    callbackRef.current = onFilesPasted
  }, [onFilesPasted])

  useEffect(() => {
    if (!enabled) return

    let lastNativePasteAt = 0

    const handlePaste = (event: ClipboardEvent) => {
      const now = Date.now()
      // Any paste event means the browser handled the keys, so the permission prompt below is not needed
      lastNativePasteAt = now
      const clipboard = event.clipboardData
      if (!clipboard) return
      // Office programs add a picture of the copied text: in a text field the text is what is wanted
      if (isEditableTarget(event.target) && clipboard.types.includes('text/plain')) return

      const extracted: File[] = []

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

    // Explicit Cmd+V (macOS metaKey) / Ctrl+V (Windows/Linux ctrlKey) handler for browsers
    // where ClipboardEvent may not trigger without an active editable focus target.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return
      if (event.key.toLowerCase() !== 'v') return
      if (isEditableTarget(event.target)) return

      const triggerTime = Date.now()
      window.setTimeout(() => {
        // Skip fallback if native `paste` event already handled this keystroke
        if (Date.now() - lastNativePasteAt < 250 || triggerTime <= lastNativePasteAt) return
        if (typeof navigator === 'undefined' || typeof navigator.clipboard?.read !== 'function') {
          return
        }
        void navigator.clipboard
          .read()
          .then(async (items) => {
            const files: File[] = []
            const now = Date.now()
            let idx = 1
            for (const item of items) {
              const imgType = item.types.find((t) => t.startsWith('image/'))
              if (!imgType) continue
              const blob = await item.getType(imgType)
              const ext = imgType.includes('jpeg') ? 'jpg' : imgType.includes('webp') ? 'webp' : 'png'
              files.push(new File([blob], `clipboard-${now}-${idx}.${ext}`, { type: imgType, lastModified: now }))
              idx += 1
            }
            if (files.length > 0) {
              callbackRef.current(files)
            }
          })
          .catch(() => {
            // Gracefully ignore clipboard permission denials
          })
      }, 60)
    }

    window.addEventListener('paste', handlePaste)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('paste', handlePaste)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [enabled])
}
