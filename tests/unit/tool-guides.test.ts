import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { loadCore } from './load.ts'

const { getActiveTools } = await loadCore<typeof import('../../src/core/registry')>('registry.ts')
const { TOOL_GUIDES } = await loadCore<typeof import('../../src/core/tool-guides')>('tool-guides.ts')
const { SITE_URL } = await loadCore<typeof import('../../src/core/site')>('site.ts')

const ids = getActiveTools().map((tool) => tool.id)

test('every tool has a guide, and no guide is left over', () => {
  assert.deepEqual(Object.keys(TOOL_GUIDES).sort(), [...ids].sort())
})

for (const id of ids) {
  test(`the guide of ${id} says the same in both languages`, () => {
    const guide = TOOL_GUIDES[id]
    assert.equal(guide.id.steps.length, 3)
    assert.equal(guide.en.steps.length, 3)
    assert.ok(guide.id.questions.length >= 2 && guide.id.questions.length <= 3)
    assert.equal(guide.en.questions.length, guide.id.questions.length)
    for (const { q, a } of [...guide.id.questions, ...guide.en.questions]) {
      assert.match(q, /\?$/)
      assert.match(a, /\.$/)
    }
  })

  test(`${id} has its own picture for shared links`, () => {
    const file = `public/og/${id}.png`
    assert.ok(existsSync(file), `${file} is missing: run npm run og`)
    const header = readFileSync(file).subarray(16, 24)
    assert.deepEqual([header.readUInt32BE(0), header.readUInt32BE(4)], [1200, 630])
  })
}

test('vercel.json, which cannot read site.ts, names the same address', () => {
  assert.ok(readFileSync('vercel.json', 'utf8').includes(`"value": "${SITE_URL}"`))
})
