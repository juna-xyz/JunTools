import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadCore } from './load.ts'

const { isUntouched, removePage, shiftPage, startPages, turnPage } =
  await loadCore<typeof import('../../src/core/page-arrangement')>('page-arrangement.ts')

const order = (pages: readonly { id: number }[]) => pages.map((page) => page.id)

test('starts with every page in its own place', () => {
  assert.deepEqual(startPages(3), [{ id: 1, turn: 0 }, { id: 2, turn: 0 }, { id: 3, turn: 0 }])
  assert.equal(isUntouched(startPages(3), 3), true)
})

test('moves a page one place and stops at both ends', () => {
  const pages = startPages(3)
  assert.deepEqual(order(shiftPage(pages, 3, -1)), [1, 3, 2])
  assert.deepEqual(order(shiftPage(pages, 1, 1)), [2, 1, 3])
  // The same list back means there is nothing to undo
  assert.equal(shiftPage(pages, 1, -1), pages)
  assert.equal(shiftPage(pages, 3, 1), pages)
})

test('four quarter turns bring a page back', () => {
  let pages = startPages(2)
  const turns = [1, 2, 3, 4].map(() => {
    pages = turnPage(pages, 2)
    return pages[1].turn
  })
  assert.deepEqual(turns, [90, 180, 270, 0])
  assert.equal(pages[0].turn, 0)
  assert.equal(isUntouched(pages, 2), true)
})

test('removes a page but never the last one', () => {
  const pages = removePage(startPages(2), 1)
  assert.deepEqual(order(pages), [2])
  assert.equal(isUntouched(pages, 2), false)
  assert.equal(removePage(pages, 2), pages)
})

test('a change to the list leaves the earlier list alone, so it can be undone', () => {
  const pages = startPages(3)
  const before = structuredClone(pages)
  removePage(turnPage(shiftPage(pages, 3, -1), 1), 2)
  assert.deepEqual(pages, before)
})
