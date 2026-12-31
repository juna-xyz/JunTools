import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadCore } from './load.ts'

const { formatClock, parseClock, parseClockRange } =
  await loadCore<typeof import('../../src/core/clock')>('clock.ts')

test('reads MM:SS and HH:MM:SS', () => {
  const times: [string, number][] = [
    ['0:05', 5],
    ['00:05', 5],
    ['1:15', 75],
    ['59:59', 3599],
    ['1:01:15', 3675],
    ['01:01:15', 3675],
    [' 1:15 ', 75],
    ['1:00\n', 60],
  ]
  for (const [text, seconds] of times) assert.equal(parseClock(text), seconds, JSON.stringify(text))
})

test('refuses everything else', () => {
  const others = ['', '5', '1:5', '1:60', '60:00', '1:60:00', '-1:00', '1:00-2:00', "1:00'", '1:00;ls', '1.5', 'abc', '１:00', '100:00:00']
  for (const text of others) assert.equal(parseClock(text), null, JSON.stringify(text))
})

test('writes times the way it reads them', () => {
  const times: [number, string][] = [
    [0, '0:00'],
    [5, '0:05'],
    [12.7, '0:12'],
    [75, '1:15'],
    [3600, '1:00:00'],
    [3675, '1:01:15'],
    [-3, '0:00'],
  ]
  for (const [seconds, text] of times) assert.equal(formatClock(seconds), text)
  for (let seconds = 0; seconds < 8000; seconds += 7) assert.equal(parseClock(formatClock(seconds)), seconds)
})

test('an empty field means the beginning or the end', () => {
  assert.deepEqual(parseClockRange('', ''), { ok: true, start: 0, end: null })
  assert.deepEqual(parseClockRange('0:10', ''), { ok: true, start: 10, end: null })
  assert.deepEqual(parseClockRange('', '0:30'), { ok: true, start: 0, end: 30 })
  assert.deepEqual(parseClockRange('0:10', '0:30'), { ok: true, start: 10, end: 30 })
})

test('refuses a range that is reversed, empty or unreadable', () => {
  const ranges: [string, string][] = [
    ['0:31', '0:30'],
    ['0:30', '0:30'],
    ['', '0:00'],
    ['x', ''],
    ['', 'x'],
  ]
  for (const [start, end] of ranges) assert.equal(parseClockRange(start, end).ok, false, `${start} - ${end}`)
  const unreadable = parseClockRange('abc', '')
  assert.match(unreadable.ok ? '' : unreadable.error, /MM:SS atau HH:MM:SS/)
})
