export interface InAppBrowserInfo {
  appName: 'WhatsApp' | 'Instagram' | 'Facebook' | 'LINE' | 'TikTok'
}

const IN_APP_PATTERNS: ReadonlyArray<{
  appName: InAppBrowserInfo['appName']
  pattern: RegExp
}> = [
  { appName: 'WhatsApp', pattern: /WhatsApp/i },
  { appName: 'Instagram', pattern: /Instagram/i },
  { appName: 'Facebook', pattern: /FBAN|FBAV|FB_IAB/i },
  { appName: 'LINE', pattern: /\bLine\//i },
  { appName: 'TikTok', pattern: /TikTok|BytedanceWebview|musical_ly/i },
]

/**
 * Lightweight User-Agent check for common social/chat in-app WebViews where
 * `blob:` downloads are frequently restricted or silently blocked.
 */
export function detectInAppBrowser(userAgent?: string): InAppBrowserInfo | null {
  const ua =
    userAgent !== undefined
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent || ''
        : ''

  if (!ua) return null

  for (const entry of IN_APP_PATTERNS) {
    if (entry.pattern.test(ua)) {
      return { appName: entry.appName }
    }
  }
  return null
}
