import { AlertTriangle, ArrowLeft, Loader2, RotateCcw } from 'lucide-react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isAutoReloading, reloadToLatest } from '../../core/app-update'

interface ErrorBoundaryProps {
  children: ReactNode
  scope: 'app' | 'tool'
  /** Optional custom navigation handler back to Catalog (for router-mounted boundaries). */
  onNavigateHome?: () => void
}

interface ErrorBoundaryState {
  hasError: boolean
  isLoadError: boolean
  isReloading: boolean
  errorSummary: string
  attemptKey: number
}

function isEnglishLocale(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.lang === 'en') {
    return true
  }
  return false
}

/** The page's code could not be fetched: offline, or a release removed the files of an old tab. */
function isLoadError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error)
  return /dynamically imported module|importing a module script failed|preload css/i.test(text)
}

function formatSafeErrorSummary(error: unknown): string {
  if (error instanceof Error) {
    const raw = (error.message || error.name || '').trim()
    if (raw) {
      return raw.slice(0, 180)
    }
  }
  return isEnglishLocale()
    ? 'An unexpected runtime error occurred while rendering this page.'
    : 'Terjadi kesalahan runtime tak terduga saat memproses halaman.'
}

/**
 * Global and per-tool React Error Boundary with Simplicity recovery UI.
 * Prevents blank screens on extreme files or unexpected runtime exceptions while
 * allowing instant tool state reset or navigation back to the Catalog.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    isLoadError: false,
    isReloading: false,
    errorSummary: '',
    attemptKey: 0,
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      isLoadError: isLoadError(error),
      errorSummary: formatSafeErrorSummary(error),
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error is intentionally captured for clean UI recovery without crashing the tree.
  }

  private handleReset = (): void => {
    // The browser remembers a failed import, so only a reload can fetch it again
    if (this.state.isLoadError) {
      this.setState({ isReloading: true })
      void reloadToLatest()
      return
    }
    this.setState((prev) => ({
      hasError: false,
      isLoadError: false,
      errorSummary: '',
      attemptKey: prev.attemptKey + 1,
    }))
  }

  private handleGoHome = (): void => {
    // After a load error the other tools are missing too, so the catalog has to come from a fresh page
    if (this.props.onNavigateHome && !this.state.isLoadError) {
      this.setState((prev) => ({
        hasError: false,
        isLoadError: false,
        errorSummary: '',
        attemptKey: prev.attemptKey + 1,
      }))
      this.props.onNavigateHome()
      return
    }

    const baseUrl = import.meta.env.BASE_URL || '/'
    window.location.assign(baseUrl)
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return <div key={this.state.attemptKey}>{this.props.children}</div>
    }

    const isAppScope = this.props.scope === 'app'
    const isEn = isEnglishLocale()

    // The page is already on its way out; an error would only flash by
    if (this.state.isLoadError && isAutoReloading()) {
      return (
        <div role="status" className="flex min-h-[45vh] items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
          <span className="sr-only">{isEn ? 'Reloading…' : 'Memuat ulang…'}</span>
        </div>
      )
    }

    return (
      <div
        role="alert"
        data-testid={`error-boundary-${this.props.scope}`}
        className={
          isAppScope
            ? 'flex min-h-[100dvh] items-center justify-center bg-[#0A0A0C] px-4 py-10 text-[#F4F4F5]'
            : 'mx-auto my-8 max-w-xl'
        }
      >
        <div className="w-full max-w-xl rounded-lg border border-white/[0.10] bg-[#111216] p-6">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-red-500/25 bg-red-500/10 text-red-400">
              <AlertTriangle className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </span>

            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-semibold tracking-tight text-[#F4F4F5]">
                {this.state.isLoadError
                  ? isEn
                    ? 'This page could not be loaded'
                    : 'Halaman ini gagal dimuat'
                  : isAppScope
                  ? isEn
                    ? 'Unexpected application error occurred'
                    : 'Terjadi gangguan tak terduga pada aplikasi'
                  : isEn
                    ? 'The utility encountered an error while running'
                    : 'Utilitas mengalami kendala saat dijalankan'}
              </h2>
              <p className="text-xs leading-relaxed text-[#A1A1AA]">
                {this.state.isLoadError
                  ? isEn
                    ? 'Check your internet connection, then reload. JunTools may also have been updated since you opened it.'
                    : 'Periksa koneksi internet, lalu muat ulang. Bisa juga JunTools sudah diperbarui sejak kamu membukanya.'
                  : isEn
                  ? 'Your files remain safely on your device and are never uploaded. Try resetting the view or returning to the catalog.'
                  : 'File kamu tetap aman di perangkat dan tidak pernah diunggah ke server. Coba reset tampilan utilitas atau kembali ke katalog.'}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-md border border-white/[0.06] bg-[#0A0A0C] px-3 py-2.5">
            <p className="font-mono text-[11px] leading-relaxed break-words text-[#A1A1AA]">
              <span className="text-[#71717A]">Detail: </span>
              {this.state.errorSummary}
            </p>
          </div>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              id="error-boundary-reset-btn"
              disabled={this.state.isReloading}
              onClick={this.handleReset}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white disabled:cursor-wait disabled:bg-[#17191F] disabled:text-[#A1A1AA] sm:min-h-[36px]"
            >
              {this.state.isReloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {this.state.isReloading
                  ? isEn
                    ? 'Reloading…'
                    : 'Memuat ulang…'
                  : this.state.isLoadError
                    ? isEn
                      ? 'Reload'
                      : 'Muat Ulang'
                    : 'Reset tool'}
              </span>
            </button>

            <button
              type="button"
              id="error-boundary-home-btn"
              onClick={this.handleGoHome}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-4 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.18] hover:text-[#F4F4F5] sm:min-h-[36px]"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{isEn ? 'Back to Catalog' : 'Kembali ke Katalog'}</span>
            </button>
          </div>
        </div>
      </div>
    )
  }
}
