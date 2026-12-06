import { Loader2 } from 'lucide-react'
import { Suspense, type ReactNode } from 'react'
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ErrorBoundary } from './components/layout/ErrorBoundary'
import { Layout } from './components/layout/Layout'
import { useT } from './core/preferences'
import { getActiveTools } from './core/registry'
import { LandingPage } from './pages/LandingPage'
import { NotFoundPage } from './pages/NotFoundPage'

function RouteLoadingFallback() {
  const { pick } = useT()
  return (
    <div className="flex min-h-[45vh] flex-col items-center justify-center gap-2.5 text-[#71717A]">
      <Loader2 className="h-5 w-5 animate-spin text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
      <p className="font-mono text-xs">{pick('Memuat utilitas…', 'Loading utility…')}</p>
    </div>
  )
}

function ToolRouteBoundary({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <ErrorBoundary
      key={location.pathname}
      scope="tool"
      onNavigateHome={() => void navigate('/')}
    >
      <Suspense fallback={<RouteLoadingFallback />}>{children}</Suspense>
    </ErrorBoundary>
  )
}

export function App() {
  const activeTools = getActiveTools()

  return (
    <ErrorBoundary scope="app">
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Layout>
          <Routes>
            <Route
              path="/"
              element={
                <ToolRouteBoundary>
                  <LandingPage />
                </ToolRouteBoundary>
              }
            />
            {activeTools.map((tool) => {
              const ToolComponent = tool.component!
              return (
                <Route
                  key={tool.id}
                  path={tool.route}
                  element={
                    <ToolRouteBoundary>
                      <ToolComponent />
                    </ToolRouteBoundary>
                  }
                />
              )
            })}
            <Route
              path="*"
              element={
                <ToolRouteBoundary>
                  <NotFoundPage />
                </ToolRouteBoundary>
              }
            />
          </Routes>
        </Layout>
      </BrowserRouter>
    </ErrorBoundary>
  )
}

export default App
