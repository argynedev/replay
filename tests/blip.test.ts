/** All six OWLs are one blip. Only the number tells them apart, so it stands in every label. */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import { buildModel, debrief, mountReplay } from '../src/index.ts'
import { SHAPE_PATHS, SQUADRON } from '../src/squadron.ts'
import { all, dom, example, one, read, root } from './helpers.ts'

/** The round blip on the 24 grid. */
const BLIP = 'M12 .5A11.5 11.5 0 1 1 12 23.5A11.5 11.5 0 1 1 12 .5Z'
const NUMBERS = ['OWL-01', 'OWL-02', 'OWL-03', 'OWL-04', 'OWL-05', 'OWL-06']
const marks = new URL('../creative/owl/marks.json', root)

function mounted(t: TestContext) {
  const page = dom()
  const handle = mountReplay(page.host, example('v1/complete'))
  t.after(async () => { handle.destroy(); await page.close() })
  one<HTMLButtonElement>(page.host, '[data-context="owl"]').click()
  return page
}

test('all six OWLs have one drawing and six numbers', () => {
  assert.deepEqual(SQUADRON.map((o) => SHAPE_PATHS[o.shape]), Array(6).fill(BLIP))
  assert.deepEqual(SQUADRON.map((o) => o.number), NUMBERS)
})

test('the drawing is the one in the creative marks', { skip: !existsSync(marks) && 'no creative package beside this one' }, () => {
  const { owls } = JSON.parse(readFileSync(marks, 'utf8'))
  assert.deepEqual(owls.map((o: any) => [o.number, o.callsign, o.outline]), SQUADRON.map((o) => [o.number, o.callsign, BLIP]))
})

test('every blip on the page is drawn the same', (t) => {
  const page = mounted(t)
  for (const place of ['.argr-owl', '.argr-mark', '.argr-lane .argr-owlname', '.argr-events', '.argr-owlblock h4', 'dialog']) {
    const paths = all(page.host, `${place} [data-shape] path`)
    assert.ok(paths.length > 0, place)
    for (const path of paths) assert.equal(path.getAttribute('d'), BLIP, place)
  }
  // The hollow outline of a blip not yet reached is wider than the drawing and must not be cut off.
  for (const svg of all(page.host, 'svg.argr-shape')) assert.equal(svg.getAttribute('overflow'), 'visible')
})

test('the number stands in every label, also for screen readers', (t) => {
  const page = mounted(t)
  for (const name of all(page.host, '.argr-owlname')) assert.match(name.textContent!, /OWL-0[1-6]$/)
  for (const lane of all(page.host, '.argr-lane')) assert.match(one(lane, '.argr-owlname').textContent!, /OWL-0[1-6]$/)
  const buttons = all(page.host, '.argr-mark')
  assert.ok(buttons.length > 0)
  for (const button of buttons) assert.match(button.getAttribute('aria-label')!, /^[A-Z]+ OWL-0[1-6], /)
  const made = example('v1/complete')
  const headings = debrief(buildModel(made.report, made.replay)).map((s) => s.heading)
  for (const { callsign, number } of SQUADRON) assert.ok(headings.includes(`${callsign} (${number})`), callsign)
})

test('a callsign outside the squadron keeps the star', () => {
  const made = example('v1/complete')
  made.report.findings[0].agent = 'STRANGER'
  const owl = buildModel(made.report, made.replay).owls.find((o) => o.name === 'STRANGER')!
  assert.equal(owl.shape, 'star')
  assert.notEqual(SHAPE_PATHS.star, BLIP)
})

test('nothing says the OWLs differ by their drawing', (t) => {
  const words = /triangle|square|diamond|pentagon|hexagon|\bshapes?\b/i
  assert.doesNotMatch(read('README.md'), words)
  assert.doesNotMatch(mounted(t).host.querySelector('.argr')!.textContent!.replace(/\.argr[^}]*}/g, ''), words)
})

test('a problem that names two OWLs gives both numbers', () => {
  const made = example('v1/complete')
  const event = made.replay.events.find((e: any) => e.agent === 'SENTINEL')
  event.agent = 'CORTEX'
  const found = buildModel(made.report, made.replay).problems.find((p) => p.code === 'agent-mismatch')!
  assert.match(found.message, /to CORTEX \(OWL-02\), and the report credits SENTINEL \(OWL-01\)\./)
})
