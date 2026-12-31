import { tr } from './locale'

const CLOCK = /^(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)$/

/** Seconds in `MM:SS` or `HH:MM:SS`, or null for any other text. */
export function parseClock(text: string): number | null {
  const match = CLOCK.exec(text.trim())
  return match ? Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null
}

/** `75` → `1:15`, `3675` → `1:01:15`. */
export function formatClock(totalSeconds: number): string {
  const total = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}

export type ClockRange =
  /** `end: null` means "until the end". */
  { ok: true; start: number; end: number | null } | { ok: false; error: string }

/** Reads a typed part of a video. An empty field stands for the beginning or the end. */
export function parseClockRange(startText: string, endText: string): ClockRange {
  const start = startText.trim() ? parseClock(startText) : 0
  const end = endText.trim() ? parseClock(endText) : null
  if (start === null || (end === null && endText.trim())) {
    return {
      ok: false,
      error: tr(
        'Tulis waktu sebagai MM:DD atau JJ:MM:DD, misalnya 1:30 atau 1:05:00.',
        'Write times as MM:SS or HH:MM:SS, for example 1:30 or 1:05:00.',
      ),
    }
  }
  if (end !== null && start >= end) {
    return { ok: false, error: tr('Waktu awal harus lebih kecil dari waktu akhir.', 'The start must come before the end.') }
  }
  return { ok: true, start, end }
}
