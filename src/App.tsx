import { Loader2 } from 'lucide-react'
import { Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Layout } from './components/layout/Layout'
import { getActiveTools } from './core/registry'
import { LandingPage } from './pages/LandingPage'
import { NotFoundPage } from './pages/NotFoundPage'

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-[45vh] flex-col items-center justify-center gap-2.5 text-[#71717A]">
      <Loader2 className="h-5 w-5 animate-spin text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
      <p className="font-mono text-xs">Memuat utilitas…</p>
    </div>
  )
}

export function App() {
  const activeTools = getActiveTools()

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Layout>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            {activeTools.map((tool) => {
              const ToolComponent = tool.component!
              return <Route key={tool.id} path={tool.route} element={<ToolComponent />} />
            })}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </Layout>
    </BrowserRouter>
  )
}

export default App
