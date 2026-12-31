/** One page of a PDF whose pages are being arranged. */
export interface ArrangedPage {
  /** Page number in the original file. */
  id: number
  /** Clockwise turn on top of the rotation the page already has. */
  turn: 0 | 90 | 180 | 270
}

export function startPages(pageCount: number): ArrangedPage[] {
  return Array.from({ length: pageCount }, (_, index) => ({ id: index + 1, turn: 0 }))
}

/** Whether saving would give the same pages as the original file. */
export function isUntouched(pages: readonly ArrangedPage[], pageCount: number): boolean {
  return pages.length === pageCount && pages.every((page, index) => page.id === index + 1 && page.turn === 0)
}

// Each change returns a new list, or the same one when there was nothing to change

export function turnPage(pages: ArrangedPage[], id: number): ArrangedPage[] {
  return pages.map((page) => (page.id === id ? { id, turn: ((page.turn + 90) % 360) as ArrangedPage['turn'] } : page))
}

/** A PDF cannot be empty, so the last page stays. */
export function removePage(pages: ArrangedPage[], id: number): ArrangedPage[] {
  return pages.length > 1 ? pages.filter((page) => page.id !== id) : pages
}

export function shiftPage(pages: ArrangedPage[], id: number, step: -1 | 1): ArrangedPage[] {
  const from = pages.findIndex((page) => page.id === id)
  const to = from + step
  if (from < 0 || to < 0 || to >= pages.length) return pages
  return pages.with(from, pages[to]).with(to, pages[from])
}
