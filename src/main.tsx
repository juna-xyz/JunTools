import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

/**
 * Restores deep-linked SPA routes redirected from GitHub Pages `404.html`
 * synchronously before `<BrowserRouter>` reads `window.location`.
 * Guards strictly against protocol-relative (`//evil.com`) and backslash paths.
 */
function restoreSpaRedirect(): void {
  try {
    const redirect = window.sessionStorage.getItem('juntools:spa-redirect')
    if (!redirect) return
    window.sessionStorage.removeItem('juntools:spa-redirect')
    if (redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/\\')) {
      window.history.replaceState(null, '', redirect)
    }
  } catch {
    // Ignore strict private-mode storage restrictions
  }
}

restoreSpaRedirect()

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root container #root tidak ditemukan di index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
