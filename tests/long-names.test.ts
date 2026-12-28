/** A long file path, release name or pointer keeps both ends, so that files in one deep folder stay apart. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { buildModel, debriefText, mountReplay } from '../src/index.ts'
import { all, dom, example, one } from './helpers.ts'

const folder = `packages/contracts/${'src/modules/governance/'.repeat(13)}`
const vault = `${folder}Vault.json`
const treasury = `${folder}Treasury.json`

/** The complete example with its first two evidence records changed. */
function withEvidence(first: object, second: object = {}) {
  const records = example('v1/complete')
  Object.assign(records.report.evidence[0], first)
  Object.assign(records.report.evidence[1], second)
  return records
}
const shownAs = (records: ReturnType<typeof example>) => buildModel(records.report, records.replay).findings[0]!.evidence

function mounted(t: TestContext, records: ReturnType<typeof example>) {
  const page = dom()
  const handle = mountReplay(page.host, records)
  t.after(async () => { handle.destroy(); await page.close() })
  one<HTMLButtonElement>(page.host, '[data-finding="f0"]').click()
  return page
}

test('two files in one deep folder stay apart in the model and the debrief', () => {
  const records = withEvidence({ path: vault }, { path: treasury })
  const [a, b] = shownAs(records)
  assert.notEqual(a!.path, b!.path)
  for (const [view, path] of [[a!, vault], [b!, treasury]] as const) {
    assert.equal(view.path, `${path.slice(0, 180)}…${path.slice(-119)}`)
  }
  const text = debriefText(buildModel(records.report, records.replay))
  assert.ok(text.includes('governance/Vault.json') && text.includes('governance/Treasury.json'))
})

test('the finding dialog shows the whole path', (t) => {
  const page = mounted(t, withEvidence({ path: vault }, { path: treasury }))
  const written = one(page.host, 'dialog').textContent!
  assert.ok(written.includes(vault) && written.includes(treasury))
})

test('release names and pointers keep both ends too', () => {
  const long = (end: string) => `${'x'.repeat(400)}${end}`
  const [view] = shownAs(withEvidence({ release: long('-rc.2'), pointer: long('/fee') }))
  assert.ok(view!.release!.endsWith('-rc.2') && view!.release!.length === 300)
  assert.ok(view!.pointer!.endsWith('/fee') && view!.pointer!.length === 300)
  const records = example('v1/complete')
  records.report.releases.head.release = long('-rc.2')
  assert.ok(buildModel(records.report, records.replay).releases[1]!.release!.endsWith('-rc.2'))
})

test('a name of 300 characters is whole, and one more cuts the middle', () => {
  const path = (length: number) => shownAs(withEvidence({ path: 'p'.repeat(length - 1) + 'q' }))[0]!.path!
  assert.equal(path(300), `${'p'.repeat(299)}q`)
  assert.equal(path(301), `${'p'.repeat(180)}…${'p'.repeat(118)}q`)
})

test('neither cut splits a surrogate pair', () => {
  // The pairs straddle the end of the first 180 and the start of the last 119.
  const path = `${'a'.repeat(179)}😀${'b'.repeat(300)}😀${'c'.repeat(118)}`
  const [view] = shownAs(withEvidence({ path }))
  assert.ok(view!.path!.isWellFormed(), view!.path!)
  assert.equal(view!.path, `${'a'.repeat(179)}…${'c'.repeat(118)}`)
})

test('hidden characters near either end are still marked', (t) => {
  const path = `a\u202E${'b'.repeat(400)}\u200Fz`
  const records = withEvidence({ path })
  const [view] = shownAs(records)
  assert.ok(view!.path!.startsWith('a[U+202E]b') && view!.path!.endsWith('b[U+200F]z'))
  const page = mounted(t, records)
  const written = all(page.host, 'dialog dd').map((dd) => dd.textContent)
  assert.ok(written.includes(`a[U+202E]${'b'.repeat(400)}[U+200F]z`))
})
