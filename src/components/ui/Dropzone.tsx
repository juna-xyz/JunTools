import { ClipboardPaste, ImagePlus, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react'

interface DropzoneProps {
  onFilesSelected: (files: File[]) => void
  accept?: string
  multiple?: boolean
  disabled?: boolean
  compact?: boolean
  id?: string
}

export function Dropzone({
  onFilesSelected,
  accept = 'image/jpeg,image/png,.jpg,.jpeg,.png',
  multiple = true,
  disabled = false,
  compact = false,
  id = 'file-dropzone',
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepthRef = useRef(0)
  const [isDraggingOver, setIsDraggingOver] = useState(false)

  const handleOpenPicker = () => {
    if (disabled) return
    inputRef.current?.click()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handleOpenPicker()
    }
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files
    if (fileList && fileList.length > 0) {
      onFilesSelected(Array.from(fileList))
    }
    // Reset input value so picking the same file again triggers onChange
    event.target.value = ''
  }

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (disabled) return
    dragDepthRef.current += 1
    setIsDraggingOver(true)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (disabled) return
    event.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDraggingOver(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = 0
    setIsDraggingOver(false)
    if (disabled) return
    const dropped = Array.from(event.dataTransfer.files)
    if (dropped.length > 0) {
      onFilesSelected(dropped)
    }
  }

  if (compact) {
    return (
      <div
        id={id}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-label="Tambah gambar JPG atau PNG"
        onClick={handleOpenPicker}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group flex items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
          disabled
            ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 opacity-50'
            : isDraggingOver
              ? 'border-[#38BDF8] bg-[#38BDF8]/12'
              : 'border-slate-700/90 bg-slate-900/55 hover:border-[#38BDF8]/60 hover:bg-slate-900/80'
        }`}
      >
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={handleInputChange}
          className="sr-only"
        />
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#38BDF8]/12 text-[#38BDF8]">
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="text-left">
            <p className="text-sm font-semibold text-slate-100">Tambah Gambar ke Antrean</p>
            <p className="text-xs text-slate-400">
              Tarik file ke sini, pilih dari perangkat, atau tekan{' '}
              <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                Ctrl+V
              </kbd>
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-lg bg-[#38BDF8] px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors group-hover:bg-sky-300">
          Pilih File
        </span>
      </div>
    )
  }

  return (
    <div
      id={id}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label="Unggah atau tarik gambar JPG dan PNG ke area ini"
      onClick={handleOpenPicker}
      onKeyDown={handleKeyDown}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`glass-panel group relative flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[300px] sm:px-10 ${
        disabled
          ? 'cursor-not-allowed border-slate-800 opacity-50'
          : isDraggingOver
            ? 'scale-[1.005] border-[#38BDF8] bg-[#38BDF8]/10'
            : 'border-slate-700/80 hover:border-[#38BDF8]/65'
      }`}
    >
      <input
        ref={inputRef}
        id={`${id}-input`}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={handleInputChange}
        className="sr-only"
      />

      <div
        className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border transition-transform duration-200 ${
          isDraggingOver
            ? 'scale-105 border-[#38BDF8]/60 bg-[#38BDF8]/20 text-[#38BDF8]'
            : 'border-slate-700/80 bg-slate-900/90 text-[#38BDF8] group-hover:scale-105 group-hover:border-[#38BDF8]/40'
        }`}
      >
        <Upload className="h-6 w-6" aria-hidden="true" />
      </div>

      <h2 className="text-lg font-bold tracking-tight text-slate-100 sm:text-xl">
        {isDraggingOver ? 'Lepaskan gambar di sini' : 'Tarik & lepaskan gambar JPG / PNG'}
      </h2>

      <p className="mt-2 max-w-md text-sm text-slate-400">
        Pilih banyak file sekaligus tanpa batas jumlah. Validasi otomatis berbasis{' '}
        <span className="font-mono text-xs text-slate-300">magic bytes</span> agar file rusak terisolasi aman.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <span className="inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-sm transition-colors group-hover:bg-sky-300">
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          <span>Pilih Gambar</span>
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5 text-xs font-medium text-slate-300">
          <ClipboardPaste className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
          <span>Atau tempel</span>
          <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-100">
            Ctrl+V
          </kbd>
        </span>
      </div>

      <p className="mt-5 font-mono text-[11px] text-slate-500">
        Format didukung: JPG / JPEG · PNG · Tanpa upload ke server
      </p>
    </div>
  )
}
