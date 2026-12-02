import { Plus, Upload } from 'lucide-react'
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
        className={`flex items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] ${
          disabled
            ? 'cursor-not-allowed border-white/[0.06] bg-[#111216] opacity-50'
            : isDraggingOver
              ? 'border-[#38BDF8] bg-[#17191F]'
              : 'border-white/[0.12] bg-[#111216] hover:border-white/[0.22] hover:bg-[#17191F]'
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
        <div className="flex min-w-0 items-center gap-2.5 text-left">
          <Plus className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
          <p className="truncate text-xs text-[#A1A1AA]">
            <span className="font-medium text-[#F4F4F5]">Tambah gambar</span> — tarik ke sini, pilih
            file, atau tempel{' '}
            <kbd className="rounded border border-white/[0.12] bg-[#0A0A0C] px-1 py-0.5 font-mono text-[10px] text-[#F4F4F5]">
              Ctrl+V
            </kbd>
          </p>
        </div>
        <span className="shrink-0 rounded-md border border-white/[0.12] bg-[#17191F] px-2.5 py-1 text-xs font-medium text-[#F4F4F5]">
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
      className={`group flex min-h-[300px] flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[340px] sm:px-10 ${
        disabled
          ? 'cursor-not-allowed border-white/[0.06] bg-[#111216] opacity-50'
          : isDraggingOver
            ? 'border-[#38BDF8] bg-[#17191F]'
            : 'border-white/[0.14] bg-[#111216] hover:border-white/[0.26] hover:bg-[#14161B]'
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

      <Upload
        className={`mb-4 h-6 w-6 transition-colors ${
          isDraggingOver ? 'text-[#38BDF8]' : 'text-[#A1A1AA] group-hover:text-[#F4F4F5]'
        }`}
        strokeWidth={1.5}
        aria-hidden="true"
      />

      <p className="max-w-md text-sm font-medium text-[#F4F4F5] sm:text-base">
        {isDraggingOver
          ? 'Lepaskan gambar untuk menambahkan ke antrean'
          : 'Tarik gambar JPG/PNG ke sini, pilih file, atau tempel dengan Ctrl+V'}
      </p>

      <p className="mt-1.5 font-mono text-xs text-[#71717A]">
        JPG / PNG · Multi-file tanpa batas · Validasi magic bytes
      </p>

      <span className="mt-6 inline-flex items-center rounded-md bg-[#F4F4F5] px-4 py-2 text-xs font-semibold text-[#0A0A0C] transition-colors group-hover:bg-white">
        Pilih File
      </span>
    </div>
  )
}
