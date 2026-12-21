import { Briefcase, ChevronDown, ChevronUp, Loader2, Printer, SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import { FilenameInput } from '../../../components/ui/FilenameInput'
import { PresetChips, type PresetChipOption } from '../../../components/ui/PresetChips'
import { getDefaultPdfFileName } from '../../../core/download'
import { extractBaseName } from '../../../core/filename'
import { useT } from '../../../core/preferences'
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
  defaultBaseName?: string
  fileCount: number
  isConverting: boolean
  disabled?: boolean
  onUpdateSettings: (partial: Partial<PdfConversionSettings>) => void
  onChangeFileName: (name: string) => void
  onConvert: () => void
  onCancel: () => void
}

const PAGE_SIZE_OPTIONS: ReadonlyArray<{
  value: PageSizeOption
  label: string
  titleId: string
  titleEn: string
}> = [
  { value: 'a4', label: 'A4', titleId: 'A4 (210 × 297 mm)', titleEn: 'A4 (210 × 297 mm)' },
  {
    value: 'f4',
    label: 'F4',
    titleId: 'F4 / Folio (215 × 330 mm)',
    titleEn: 'F4 / Folio (215 × 330 mm)',
  },
  {
    value: 'letter',
    label: 'Letter',
    titleId: 'Letter (8.5 × 11 in)',
    titleEn: 'Letter (8.5 × 11 in)',
  },
  { value: 'fit', label: 'Fit', titleId: 'Sesuai Gambar', titleEn: 'Fit to Image' },
]

type QuickPresetId = 'lamaran' | 'cetak-a4' | 'cetak-f4'

const QUICK_PRESETS: Record<QuickPresetId, PdfConversionSettings> = {
  lamaran: { pageSize: 'a4', orientation: 'auto', margin: 'thin', compression: 'balanced' },
  'cetak-a4': { pageSize: 'a4', orientation: 'auto', margin: 'thin', compression: 'original' },
  'cetak-f4': { pageSize: 'f4', orientation: 'auto', margin: 'thin', compression: 'original' },
}

/** Which quick preset the current manual controls still match (`null` once the user tweaked them). */
function matchQuickPreset(settings: PdfConversionSettings): QuickPresetId | null {
  const ids = Object.keys(QUICK_PRESETS) as QuickPresetId[]
  return (
    ids.find((id) => {
      const p = QUICK_PRESETS[id]
      return (
        settings.pageSize === p.pageSize &&
        settings.orientation === p.orientation &&
        settings.margin === p.margin &&
        settings.compression === p.compression
      )
    }) ?? null
  )
}

const ORIENTATION_OPTIONS: ReadonlyArray<{ value: OrientationOption; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
]

const MARGIN_OPTIONS: ReadonlyArray<{
  value: MarginOption
  label: string
  hintId: string
  hintEn: string
}> = [
  { value: 'none', label: '0mm', hintId: 'Tanpa Margin (0mm)', hintEn: 'No Margin (0mm)' },
  { value: 'thin', label: '10mm', hintId: 'Tipis (10mm)', hintEn: 'Thin (10mm)' },
  { value: 'normal', label: '20mm', hintId: 'Normal (20mm)', hintEn: 'Normal (20mm)' },
]

const COMPRESSION_OPTIONS: ReadonlyArray<{
  value: CompressionPreset
  labelId: string
  labelEn: string
  specId: string
  specEn: string
}> = [
  {
    value: 'original',
    labelId: 'Original',
    labelEn: 'Original',
    specId: 'Tanpa re-encode · kualitas penuh',
    specEn: 'No re-encode · full quality',
  },
  {
    value: 'balanced',
    labelId: 'Seimbang',
    labelEn: 'Balanced',
    specId: 'JPEG 80% · maks 2000px',
    specEn: 'JPEG 80% · max 2000px',
  },
  {
    value: 'small',
    labelId: 'Kecil / LMS-Ready',
    labelEn: 'Small / LMS-Ready',
    specId: 'JPEG 65% · maks 1400px',
    specEn: 'JPEG 65% · max 1400px',
  },
]

function getSettingsSummary(settings: PdfConversionSettings, locale: 'id' | 'en'): string {
  const sizeLabel =
    settings.pageSize === 'a4'
      ? 'A4'
      : settings.pageSize === 'f4'
        ? 'F4'
        : settings.pageSize === 'letter'
          ? 'Letter'
          : 'Fit'
  const orientLabel =
    settings.pageSize === 'fit'
      ? locale === 'en'
        ? 'Fit to Image'
        : 'Sesuai Gambar'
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
        ? locale === 'en'
          ? 'Balanced'
          : 'Seimbang'
        : 'LMS-Ready'

  return `${sizeLabel} · ${orientLabel} · ${marginLabel} · ${compLabel}`
}

export function PdfSettingsPanel({
  settings,
  outputFileName,
  defaultBaseName,
  fileCount,
  isConverting,
  disabled = false,
  onUpdateSettings,
  onChangeFileName,
  onConvert,
  onCancel,
}: PdfSettingsPanelProps) {
  const { locale, pick } = useT()
  const [mobileOpen, setMobileOpen] = useState(false)

  const fallbackBase =
    defaultBaseName || extractBaseName(getDefaultPdfFileName(), 'pdf') || 'juntools-pdf'
  const isFitToImage = settings.pageSize === 'fit'
  const controlsDisabled = disabled || isConverting
  const quickPresetOptions: ReadonlyArray<PresetChipOption<QuickPresetId>> = [
    {
      id: 'lamaran',
      label: pick('Lampiran Lamaran', 'Job application'),
      hint: pick('A4 · ringan & rapi', 'A4 · light & tidy'),
      icon: Briefcase,
    },
    {
      id: 'cetak-a4',
      label: pick('Cetak Tajam A4', 'Sharp print A4'),
      hint: pick('A4 · kualitas asli', 'A4 · original quality'),
      icon: Printer,
    },
    {
      id: 'cetak-f4',
      label: pick('Cetak Tajam F4', 'Sharp print F4'),
      hint: pick('F4 / Folio · kualitas asli', 'F4 / Folio · original quality'),
      icon: Printer,
    },
  ]

  return (
    <aside
      aria-label={pick('Pengaturan PDF', 'PDF Settings')}
      className="w-full lg:sticky lg:top-[72px]"
    >
      <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#111216]">
        {/* Desktop Inspector Header */}
        <div className="hidden items-center justify-between border-b border-white/[0.08] px-4 py-3 lg:flex">
          <h2 className="text-xs font-semibold tracking-wide text-[#F4F4F5] uppercase">
            {pick('Pengaturan PDF', 'PDF Settings')}
          </h2>
          <span className="font-mono text-[11px] text-[#71717A]">
            {fileCount} {pick('hal.', fileCount === 1 ? 'pg' : 'pgs')}
          </span>
        </div>

        <div className="border-b border-white/[0.08] p-3.5 lg:p-4">
          <PresetChips
            testId="pdf-quick-presets"
            options={quickPresetOptions}
            activeId={matchQuickPreset(settings)}
            disabled={controlsDisabled}
            onSelect={(id) => onUpdateSettings({ ...QUICK_PRESETS[id] })}
          />
        </div>

        {/* Mobile Collapsible Header */}
        <button
          type="button"
          id="mobile-settings-toggle"
          aria-expanded={mobileOpen}
          aria-controls="pdf-settings-controls"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left lg:hidden"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <SlidersHorizontal
              className="h-4 w-4 shrink-0 text-[#A1A1AA]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F4F4F5]">
                {pick('Pengaturan PDF', 'PDF Settings')}
              </p>
              <p className="truncate font-mono text-[11px] text-[#71717A]">
                {getSettingsSummary(settings, locale)}
              </p>
            </div>
          </div>
          {mobileOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>

        {/* Single-DOM Inspector Controls */}
        <div
          id="pdf-settings-controls"
          className={`${mobileOpen ? 'block border-t border-white/[0.08]' : 'hidden'} space-y-4 p-4 lg:block lg:border-t-0`}
        >
          {/* Page Size Segmented Control */}
          <fieldset disabled={controlsDisabled} className="space-y-1.5">
            <legend className="text-[11px] font-medium text-[#A1A1AA]">
              {pick('Ukuran Halaman', 'Page Size')}
            </legend>
            <div className="grid grid-cols-4 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
              {PAGE_SIZE_OPTIONS.map((option) => {
                const active = settings.pageSize === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-size-${option.value}`}
                    title={pick(option.titleId, option.titleEn)}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ pageSize: option.value })}
                    className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[32px] ${
                      active
                        ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                        : 'text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Orientation Segmented Control */}
          <fieldset disabled={controlsDisabled || isFitToImage} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <legend className="text-[11px] font-medium text-[#A1A1AA]">
                {pick('Orientasi', 'Orientation')}
              </legend>
              {isFitToImage && (
                <span className="font-mono text-[10px] text-[#71717A]">
                  {pick('Ikuti gambar', 'Follows image')}
                </span>
              )}
            </div>
            <div
              className={`grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5 ${
                isFitToImage ? 'opacity-45' : ''
              }`}
            >
              {ORIENTATION_OPTIONS.map((option) => {
                const active = settings.orientation === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-orientation-${option.value}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ orientation: option.value })}
                    className={`min-h-[44px] rounded text-xs font-medium transition-colors sm:min-h-[32px] ${
                      active
                        ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                        : 'text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Margin Segmented Control */}
          <fieldset disabled={controlsDisabled} className="space-y-1.5">
            <legend className="text-[11px] font-medium text-[#A1A1AA]">
              {pick('Margin', 'Margins')}
            </legend>
            <div className="grid grid-cols-3 rounded-md border border-white/[0.08] bg-[#0A0A0C] p-0.5">
              {MARGIN_OPTIONS.map((option) => {
                const active = settings.margin === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-margin-${option.value}`}
                    title={pick(option.hintId, option.hintEn)}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ margin: option.value })}
                    className={`min-h-[44px] rounded font-mono text-xs font-medium transition-colors sm:min-h-[32px] ${
                      active
                        ? 'bg-[#17191F] text-[#F4F4F5] ring-1 ring-white/[0.12]'
                        : 'text-[#71717A] hover:text-[#A1A1AA]'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Compression Preset Compact Radio List */}
          <fieldset disabled={controlsDisabled} className="space-y-1.5">
            <legend className="text-[11px] font-medium text-[#A1A1AA]">
              {pick('Kompresi', 'Compression')}
            </legend>
            <div className="space-y-1.5">
              {COMPRESSION_OPTIONS.map((option) => {
                const active = settings.compression === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    id={`setting-compression-${option.value}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ compression: option.value })}
                    className={`flex min-h-[44px] w-full items-start justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'border-white/[0.16] bg-[#17191F]'
                        : 'border-white/[0.06] bg-[#0A0A0C] hover:border-white/[0.12]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-medium ${
                          active ? 'text-[#F4F4F5]' : 'text-[#A1A1AA]'
                        }`}
                      >
                        {pick(option.labelId, option.labelEn)}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#71717A]">
                        {pick(option.specId, option.specEn)}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                        active ? 'bg-[#38BDF8]' : 'border border-white/[0.16]'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* Output Filename */}
          <FilenameInput
            id="pdf-filename-input"
            testId="pdf-filename-input"
            value={outputFileName}
            onChange={onChangeFileName}
            extension="pdf"
            fallbackBase={fallbackBase}
            label={pick('Nama File Output', 'Output Filename')}
            disabled={isConverting}
          />
        </div>

        {/* Single High-Contrast Primary CTA (desktop inline; mobile also reachable in StickyMobileBar) */}
        <div className="space-y-2 border-t border-white/[0.08] p-3.5 lg:p-4">
          <button
            type="button"
            id="convert-to-pdf-btn"
            disabled={fileCount === 0 || isConverting || disabled}
            onClick={onConvert}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F4F4F5] px-4 text-xs font-semibold text-[#0A0A0C] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] disabled:cursor-not-allowed disabled:bg-[#17191F] disabled:text-[#71717A] sm:min-h-[40px]"
          >
            {isConverting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                <span>{pick('Membuat PDF…', 'Building PDF…')}</span>
              </>
            ) : (
              <span>
                {fileCount > 0
                  ? pick(
                      `Konversi ${fileCount} Gambar ke PDF`,
                      `Convert ${fileCount} Image${fileCount === 1 ? '' : 's'} to PDF`,
                    )
                  : pick('Konversi ke PDF', 'Convert to PDF')}
              </span>
            )}
          </button>

          {isConverting && (
            <button
              type="button"
              id="cancel-conversion-btn"
              onClick={onCancel}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0A0A0C] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.16] hover:text-[#F4F4F5] sm:min-h-[34px]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              <span>{pick('Batalkan', 'Cancel')}</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
