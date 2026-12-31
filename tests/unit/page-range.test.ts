import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadCore } from './load.ts'

const { parsePageRangeExpression } =
  await loadCore<typeof import('../../src/core/page-range')>('page-range.ts')

test('reads pages and ranges in the order they were typed', () => {
  const expressions: [string, number[]][] = [
    ['3', [3]],
    ['1-3, 5, 8-10', [1, 2, 3, 5, 8, 9, 10]],
    ['5,1-2', [5, 1, 2]],
    ['2-2', [2]],
    // Phone and Word keyboards write a dash instead of a hyphen
    ['1–3', [1, 2, 3]],
    ['1—3', [1, 2, 3]],
  ]
  for (const [text, pages] of expressions) {
    assert.deepEqual(parsePageRangeExpression(text, 10), { valid: true, pages }, text)
  }
})

test('a page is taken once', () => {
  assert.deepEqual(parsePageRangeExpression('2, 1-3, 2', 3), { valid: true, pages: [2, 1, 3] })
})

test('refuses what the document does not have', () => {
  for (const text of ['', '   ', '0', '0-2', '11', '9-11', '5-2', 'abc', '1;2', '-1', '1.5']) {
    assert.equal(parsePageRangeExpression(text, 10).valid, false, JSON.stringify(text))
  }
  assert.equal(parsePageRangeExpression('1', 0).valid, false)
})

test('a reversed range suggests the right order', () => {
  const result = parsePageRangeExpression('5-2', 10)
  assert.match(result.valid ? '' : result.error, /2-5/)
})

test('a huge selection is refused instead of freezing the page', () => {
  assert.equal(parsePageRangeExpression('1-10000', 1_000_000).valid, true)
  assert.equal(parsePageRangeExpression('1-10001', 1_000_000).valid, false)
})
