import {
  ChevronDown,
  ChevronUp,
  FileOutput,
  Loader2,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { GlassCard } from '../../../components/ui/GlassCard'
import { sanitizePdfFileName } from '../../../core/download'
import type {
  CompressionPreset,
  MarginOption,
  OrientationOption,
  PageSizeOption,
  PdfConversionSettings,
} from '../../../workers/image-pdf.types'

interface PdfSettingsPanelProps {
  settings: PdfConversionSettings
  outputFileName: string
  fileCount: number
  isConverting: boolean
  disabled?: boolean
  onUpdateSettings: (partial: Partial<PdfConversionSettings>) => void
  onChangeFileName: (name: string) => void
  onConvert: () => void
  onCancel: () => void
}

const PAGE_SIZE_OPTIONS: ReadonlyArray<{ value: PageSizeOption; label: string; hint: string }> = [
  { value: 'a4', label: 'A4', hint: '210 × 297 mm' },
  { value: 'letter', label: 'Letter', hint: '8.5 × 11 in' },
  { value: 'fit', label: 'Fit to Image', hint: 'Sesuai gambar' },
]

const ORIENTATION_OPTIONS: ReadonlyArray<{ value: OrientationOption; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
]

const MARGIN_OPTIONS: ReadonlyArray<{ value: MarginOption; label: string; short: string }> = [
  { value: 'none', label: 'Tanpa Margin (0mm)', short: '0mm' },
  { value: 'thin', label: 'Tipis (10mm)', short: '10mm' },
  { value: 'normal', label: 'Normal (20mm)', short: '20mm' },
]

const COMPRESSION_OPTIONS: ReadonlyArray<{
  value: CompressionPreset
  label: string
  description: string
  badge?: string
}> = [
  {
    value: 'original',
    label: 'Original',
    description: 'Tanpa re-encode jika tidak dirotasi. Kualitas penuh.',
  },
  {
    value: 'balanced',
    label: 'Seimbang',
    description: 'JPEG 80%, maks 2000px. Cepat & tajam untuk cetak/layar.',
    badge: 'Rekomendasi',
  },
  {
    value: 'small',
    label: 'Kecil / LMS-Ready',
    description: 'JPEG 65%, maks 1400px. Ideal untuk batas unggah LMS.',
  },
]

function getSettingsSummary(settings: PdfConversionSettings): string {
  const sizeLabel =
    settings.pageSize === 'a4' ? 'A4' : settings.pageSize === 'letter' ? 'Letter' : 'Fit'
  const orientLabel =
    settings.pageSize === 'fit'
      ? 'Sesuai Gambar'
      : settings.orientation === 'auto'
        ? 'Auto'
        : settings.orientation === 'portrait'
          ? 'Portrait'
          : 'Landscape'
  const marginLabel =
    settings.margin === 'none' ? '0mm' : settings.margin === 'thin' ? '10mm' : '20mm'
  const compLabel =
    settings.compression === 'original'
      ? 'Original'
      : settings.compression === 'balanced'
        ? 'Seimbang'
        : 'LMS-Ready'

  return `${sizeLabel} · ${orientLabel} · ${marginLabel} · ${compLabel}`
}

export function PdfSettingsPanel({
  settings,
  outputFileName,
  fileCount,
  isConverting,
  disabled = false,
  onUpdateSettings,
  onChangeFileName,
  onConvert,
  onCancel,
}: PdfSettingsPanelProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const sanitizedPreview = sanitizePdfFileName(outputFileName)
  const isFitToImage = settings.pageSize === 'fit'
  const controlsDisabled = disabled || isConverting

  return (
    <aside aria-label="Konfigurasi PDF" className="w-full space-y-3 lg:sticky lg:top-22 lg:space-y-0">
      <GlassCard variant="glass" className="overflow-hidden">
        {/* Desktop Header */}
        <div className="hidden items-center gap-2 border-b border-slate-800/80 px-5 py-4 lg:flex">
          <SlidersHorizontal className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
          <h2 className="text-sm font-bold tracking-tight text-slate-100">Konfigurasi PDF</h2>
        </div>

        {/* Mobile Collapsible Header */}
        <button
          type="button"
          id="mobile-settings-toggle"
          aria-expanded={mobileOpen}
          aria-controls="pdf-settings-controls"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left lg:hidden"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#38BDF8]/12 text-[#38BDF8]">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-100">Konfigurasi PDF</p>
              <p className="truncate font-mono text-[11px] text-slate-400">
                {getSettingsSummary(settings)}
              </p>
            </div>
          </div>
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/80 text-slate-300">
            {mobileOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {/* Single DOM Controls Region (always visible on desktop, collapsible on mobile) */}
        <div
          id="pdf-settings-controls"
          className={`${mobileOpen ? 'block border-t border-slate-800/80' : 'hidden'} space-y-5 p-4 lg:block lg:border-t-0 lg:p-5`}
        >
          {/* Page Size */}
          <fieldset disabled={controlsDisabled} className="space-y-2">
            <legend className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
              Ukuran Halaman
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {PAGE_SIZE_OPTIONS.map((option) => {
                const active = settings.pageSize === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-size-${option.value}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ pageSize: option.value })}
                    className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-colors ${
                      active
                        ? 'border-[#38BDF8] bg-[#38BDF8]/14 text-sky-100'
                        : 'border-slate-800 bg-slate-900/65 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-semibold">{option.label}</span>
                    <span className="mt-0.5 font-mono text-[10px] text-slate-400">{option.hint}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Orientation */}
          <fieldset disabled={controlsDisabled || isFitToImage} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <legend className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
                Orientasi
              </legend>
              {isFitToImage && (
                <span className="font-mono text-[10px] text-slate-400">Otomatis ikuti gambar</span>
              )}
            </div>
            <div className={`grid grid-cols-3 gap-2 ${isFitToImage ? 'opacity-45' : ''}`}>
              {ORIENTATION_OPTIONS.map((option) => {
                const active = settings.orientation === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-orientation-${option.value}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ orientation: option.value })}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#38BDF8] bg-[#38BDF8]/14 text-sky-100'
                        : 'border-slate-800 bg-slate-900/65 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Margin */}
          <fieldset disabled={controlsDisabled} className="space-y-2">
            <legend className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
              Margin
            </legend>
            <div className="grid grid-cols-1 gap-2">
              {MARGIN_OPTIONS.map((option) => {
                const active = settings.margin === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-margin-${option.value}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ margin: option.value })}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#38BDF8] bg-[#38BDF8]/14 text-sky-100'
                        : 'border-slate-800 bg-slate-900/65 text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <span>{option.label}</span>
                    <span className="font-mono text-[11px] text-slate-400">{option.short}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Compression Preset */}
          <fieldset disabled={controlsDisabled} className="space-y-2">
            <legend className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
              Preset Kompresi
            </legend>
            <div className="space-y-2">
              {COMPRESSION_OPTIONS.map((option) => {
                const active = settings.compression === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-compression-${option.value}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ compression: option.value })}
                    className={`flex w-full flex-col rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#38BDF8] bg-[#38BDF8]/14'
                        : 'border-slate-800 bg-slate-900/65 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${active ? 'text-sky-100' : 'text-slate-200'}`}
                      >
                        {option.label}
                      </span>
                      {option.badge && (
                        <span className="rounded-md bg-[#38BDF8]/20 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#38BDF8]">
                          {option.badge}
                        </span>
                      )}
                    </div>
                    <span className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {option.description}
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Output Filename */}
          <div className="space-y-1.5">
            <label
              htmlFor="pdf-filename-input"
              className="block text-xs font-semibold tracking-wide text-slate-300 uppercase"
            >
              Nama File Output
            </label>
            <input
              id="pdf-filename-input"
              type="text"
              value={outputFileName}
              disabled={isConverting}
              onChange={(event) => onChangeFileName(event.target.value)}
              placeholder="juntools-YYYYMMDD.pdf"
              className="w-full rounded-xl border border-slate-700/90 bg-slate-950/80 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#38BDF8] focus:outline-none disabled:opacity-50"
            />
            <p className="truncate font-mono text-[10px] text-slate-400">
              Akan disimpan sebagai: <span className="text-slate-200">{sanitizedPreview}</span>
            </p>
          </div>
        </div>

        {/* Primary Action Footer */}
        <div className="space-y-2 border-t border-slate-800/80 p-4 lg:p-5">
          <button
            type="button"
            id="convert-to-pdf-btn"
            disabled={fileCount === 0 || isConverting || disabled}
            onClick={onConvert}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/15 transition-all hover:bg-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none"
          >
            {isConverting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Membuat PDF…</span>
              </>
            ) : (
              <>
                <FileOutput className="h-4 w-4" aria-hidden="true" />
                <span>
                  {fileCount > 0 ? `Konversi ${fileCount} Gambar ke PDF` : 'Konversi ke PDF'}
                </span>
              </>
            )}
          </button>

          {isConverting && (
            <button
              type="button"
              id="cancel-conversion-btn"
              onClick={onCancel}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-rose-500/40 hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Batalkan Proses</span>
            </button>
          )}
        </div>
      </GlassCard>
    </aside>
  )
}
