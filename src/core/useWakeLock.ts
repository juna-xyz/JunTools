import { useEffect, useRef, useState } from 'react'

/**
 * Gracefully acquires a Screen Wake Lock (`navigator.wakeLock.request('screen')`) while
 * `isActive` is true, automatically re-acquiring when the tab returns to visibility and
 * deterministically releasing when `isActive` turns false or the component unmounts.
 * Never throws on browsers without Wake Lock support or under OS battery-saver denials.
 */
export function useWakeLock(isActive: boolean): boolean {
  const [isLocked, setIsLocked] = useState(false)
  const sentinelRef = useRef<WakeLockSentinel | null>(null)

  useEffect(() => {
    if (!isActive) {
      return
    }

    if (
      typeof navigator === 'undefined' ||
      !('wakeLock' in navigator) ||
      typeof navigator.wakeLock?.request !== 'function'
    ) {
      return
    }

    let cancelled = false

    const releaseCurrent = async () => {
      const current = sentinelRef.current
      sentinelRef.current = null
      if (current) {
        try {
          await current.release()
        } catch {
          // Ignore already-released sentinel errors
        }
      }
      if (!cancelled) {
        setIsLocked(false)
      }
    }

    const requestLock = async () => {
      if (cancelled || document.visibilityState !== 'visible') return
      if (sentinelRef.current && !sentinelRef.current.released) return

      try {
        const sentinel = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void sentinel.release().catch(() => {})
          return
        }

        sentinelRef.current = sentinel
        setIsLocked(true)

        sentinel.addEventListener(
          'release',
          () => {
            if (sentinelRef.current === sentinel) {
              sentinelRef.current = null
            }
            if (!cancelled) {
              setIsLocked(false)
            }
          },
          { once: true },
        )
      } catch {
        // Gracefully ignore NotAllowedError (low battery, background tab, unsupported policy)
        if (!cancelled) {
          setIsLocked(false)
        }
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestLock()
      }
    }

    void requestLock()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      void releaseCurrent()
    }
  }, [isActive])

  return isActive && isLocked
}
