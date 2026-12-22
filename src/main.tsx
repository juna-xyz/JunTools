import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { PreferencesProvider } from './components/layout/PreferencesProvider'
import { registerServiceWorker } from './core/app-update'
import { applyInitialPreferences } from './core/preferences'
import './index.css'

applyInitialPreferences()
registerServiceWorker()

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root container #root tidak ditemukan di index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    <PreferencesProvider>
      <App />
    </PreferencesProvider>
  </StrictMode>,
)
