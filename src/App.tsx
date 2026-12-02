import { Loader2 } from 'lucide-react'
import { Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { Layout } from './components/layout/Layout'
import { getActiveTools } from './core/registry'
import { LandingPage } from './pages/LandingPage'
import { NotFoundPage } from './pages/NotFoundPage'

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-slate-400">
      <Loader2 className="h-6 w-6 animate-spin text-[#38BDF8]" aria-hidden="true" />
      <p className="font-mono text-xs">Memuat modul utilitas…</p>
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
