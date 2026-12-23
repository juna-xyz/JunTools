import { Plus, Upload } from 'lucide-react'
import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react'
import { isTouchOnly, withoutPasteHint, getPasteShortcutLabel } from '../../core/platform'
import { useT } from '../../core/preferences'

interface DropzoneProps {
  onFilesSelected: (files: File[]) => void
  accept?: string
  multiple?: boolean
  disabled?: boolean
  compact?: boolean
  id?: string
  title?: string
  dragTitle?: string
  subtitle?: string
  compactTitle?: string
  compactHint?: string
  buttonLabel?: string
}

export function Dropzone({
  onFilesSelected,
  accept = 'image/*,.heic,.heif',
  multiple = true,
  disabled = false,
  compact = false,
  id = 'file-dropzone',
  title,
  dragTitle,
  subtitle,
  compactTitle,
  compactHint,
  buttonLabel,
}: DropzoneProps) {
  const { pick } = useT()
  const pasteShortcut = getPasteShortcutLabel()
  const resolvedDragTitle =
    dragTitle ?? pick('Lepaskan file untuk menambahkan ke antrean', 'Drop files to add to queue')
  const resolvedSubtitle =
    subtitle ??
    pick(
      'JPG / PNG / WebP / HEIC · Multi-file tanpa batas · Validasi magic bytes',
      'JPG / PNG / WebP / HEIC · Unlimited batch · Magic-bytes validation',
    )
  const resolvedCompactTitle = compactTitle ?? pick('Tambah file', 'Add files')
  const resolvedButtonLabel = buttonLabel ?? pick('Pilih File', 'Choose Files')
  const resolvedTitle =
    title ??
    pick(
      `Tarik gambar JPG, PNG, WebP, atau HEIC ke sini, pilih file, atau tempel dengan ${pasteShortcut}`,
      `Drag JPG, PNG, WebP, or HEIC images here, choose files, or paste with ${pasteShortcut}`,
    )
  const resolvedCompactHint =
    compactHint ??
    pick(
      `tarik ke sini, pilih file, atau tempel ${pasteShortcut}`,
      `drop here, choose files, or paste ${pasteShortcut}`,
    )
  // Phones have no Ctrl+V: drop that half of the sentence there
  const shownTitle = isTouchOnly() ? withoutPasteHint(resolvedTitle) : resolvedTitle
  const shownCompactHint = isTouchOnly() ? withoutPasteHint(resolvedCompactHint) : resolvedCompactHint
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
      onFilesSelected(multiple ? dropped : [dropped[0]])
    }
  }

  // Beside the button, not inside it: a control within a control confuses assistive technology
  const fileInput = (
    <input
      ref={inputRef}
      id={`${id}-input`}
      type="file"
      accept={accept}
      multiple={multiple}
      disabled={disabled}
      onChange={handleInputChange}
      tabIndex={-1}
      aria-hidden="true"
      className="sr-only"
    />
  )

  if (compact) {
    return (
      <div className="relative">
        {fileInput}
        <div
          id={id}
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          onClick={handleOpenPicker}
          onKeyDown={handleKeyDown}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex min-h-[48px] items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[44px] ${
            disabled
              ? 'cursor-not-allowed border-white/[0.06] bg-[#111216] opacity-50'
              : isDraggingOver
                ? 'border-[#38BDF8] bg-[#17191F]'
                : 'border-white/[0.12] bg-[#111216] hover:border-white/[0.24] hover:bg-[#17191F]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5 text-left">
            <Plus className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={1.5} aria-hidden="true" />
            <p className="truncate text-xs text-[#A1A1AA]">
              <span className="font-medium text-[#F4F4F5]">{resolvedCompactTitle}</span> —{' '}
              {shownCompactHint}
            </p>
          </div>
          <span className="shrink-0 rounded-md border border-white/[0.12] bg-[#17191F] px-2.5 py-1 text-xs font-medium text-[#F4F4F5]">
            {resolvedButtonLabel}
          </span>
        </div>
      </div>
    )
  }

  const bracketColor = isDraggingOver
    ? 'border-[#38BDF8]'
    : 'border-white/[0.22] group-hover:border-white/45'
  const bracketOffset = isDraggingOver
    ? 'inset-1.5'
    : 'inset-2.5 group-hover:inset-2'

  return (
    <div className="relative">
      {fileInput}
      <div
        id={id}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={handleOpenPicker}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative flex min-h-[296px] flex-col items-center justify-center rounded-lg border border-dashed px-6 py-12 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] sm:min-h-[330px] sm:px-10 ${
          disabled
            ? 'cursor-not-allowed border-white/[0.06] bg-[#111216] opacity-50'
            : isDraggingOver
              ? 'border-[#38BDF8]/80 bg-[#17191F]'
              : 'border-white/[0.14] bg-[#111216] hover:border-white/[0.26] hover:bg-[#14161B]'
        }`}
      >
        {/* Minimal architectural corner brackets (┌ ┐ └ ┘) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute transition-all duration-200 ${bracketOffset}`}
        >
          <span
            className={`absolute top-0 left-0 h-2.5 w-2.5 border-t-[1.5px] border-l-[1.5px] transition-colors duration-200 ${bracketColor}`}
          />
          <span
            className={`absolute top-0 right-0 h-2.5 w-2.5 border-t-[1.5px] border-r-[1.5px] transition-colors duration-200 ${bracketColor}`}
          />
          <span
            className={`absolute bottom-0 left-0 h-2.5 w-2.5 border-b-[1.5px] border-l-[1.5px] transition-colors duration-200 ${bracketColor}`}
          />
          <span
            className={`absolute right-0 bottom-0 h-2.5 w-2.5 border-r-[1.5px] border-b-[1.5px] transition-colors duration-200 ${bracketColor}`}
          />
        </div>


        <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/[0.08] bg-[#17191F] transition-colors group-hover:border-white/[0.18]">
          <Upload
            className={`h-5 w-5 transition-transform duration-200 ${
              isDraggingOver
                ? '-translate-y-0.5 text-[#38BDF8]'
                : 'text-[#A1A1AA] group-hover:-translate-y-0.5 group-hover:text-[#F4F4F5]'
            }`}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </span>

        <p className="max-w-md text-sm font-medium text-[#F4F4F5] sm:text-base">
          {isDraggingOver ? resolvedDragTitle : shownTitle}
        </p>

        <p className="mt-1.5 font-mono text-xs text-[#71717A]">{resolvedSubtitle}</p>

        <span className="mt-6 inline-flex min-h-[44px] items-center rounded-md bg-[#F4F4F5] px-5 text-xs font-semibold text-[#0A0A0C] transition-colors group-hover:bg-white sm:min-h-[36px] sm:px-4">
          {resolvedButtonLabel}
        </span>
      </div>
    </div>
  )
}
