/** A report with simulation exactly false is a real result of fixed rules. Anything else is labelled as a simulation. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import * as entry from '../src/index.ts'
import { viewerHtml } from '../scripts/viewer.ts'
import { dom, example, one } from './helpers.ts'

const { buildModel, debrief, debriefText, mountReplay, SIMULATION_LABEL } = entry
const labelFor = (simulation: unknown): string => (entry as any).simulationLabel(simulation)
const LIVE = 'Fixed rule checks of the files that were supplied.'

const records = (simulation: unknown) => {
  const made = example('v1/complete')
  if (simulation === undefined) delete made.report.simulation
  else made.report.simulation = simulation
  return made
}
const warnings = (made: ReturnType<typeof records>) => buildModel(made.report, made.replay).problems.filter((p) => p.code === 'simulation')

function mounted(t: TestContext, made: ReturnType<typeof records>) {
  const page = dom()
  const handle = mountReplay(page.host, made)
  t.after(async () => { handle.destroy(); await page.close() })
  const label = () => one(page.host, '.argr-sim').textContent
  return { ...page, handle, label }
}

test('the exported function gives the live label for false only', () => {
  assert.equal(labelFor(false), LIVE)
  for (const other of [true, undefined, null, 0, '', 'false']) assert.equal(labelFor(other), SIMULATION_LABEL, String(other))
})

test('true keeps the simulation label and has no warning', (t) => {
  const made = records(true)
  assert.deepEqual(warnings(made), [])
  const model = buildModel(made.report, made.replay)
  assert.ok(debrief(model).find((s) => s.heading === 'Mission')!.lines.includes(SIMULATION_LABEL))
  assert.ok(debriefText(model).includes(SIMULATION_LABEL))
  assert.equal(mounted(t, made).label(), SIMULATION_LABEL)
})

test('false shows the live label everywhere and never the word simulated', (t) => {
  const made = records(false)
  const model = buildModel(made.report, made.replay)
  assert.deepEqual(model.problems, [])
  assert.ok(debrief(model).find((s) => s.heading === 'Mission')!.lines.includes(LIVE))
  assert.ok(debriefText(model).includes(LIVE))
  assert.doesNotMatch(debriefText(model), /simulat/i)
  const m = mounted(t, made)
  assert.equal(m.label(), LIVE)
  assert.doesNotMatch(m.host.innerHTML, /simulat/i)
})

for (const [what, value] of [['missing', undefined], ['the text "false"', 'false'], ['zero', 0], ['null', null]] as const) {
  test(`a mark that is ${what} keeps the simulation label and warns`, (t) => {
    const made = records(value)
    const [warning, ...more] = warnings(made)
    assert.equal(more.length, 0)
    assert.equal(warning!.level, 'warning')
    assert.match(warning!.message, /does not mark itself as simulated/)
    assert.doesNotMatch(warning!.message, /version 1|only produces/i)
    assert.ok(debriefText(buildModel(made.report, made.replay)).includes(SIMULATION_LABEL))
    assert.equal(mounted(t, made).label(), SIMULATION_LABEL)
  })
}

test('the label follows an update in both directions', (t) => {
  const m = mounted(t, records(true))
  m.handle.update(records(false))
  assert.equal(m.label(), LIVE)
  m.handle.update(records(true))
  assert.equal(m.label(), SIMULATION_LABEL)
})

test('a live report that cannot be displayed is not called a simulation', (t) => {
  const page = dom()
  const create = page.document.createElement.bind(page.document)
  page.document.createElement = ((tag: string) => {
    if (tag === 'input') throw new RangeError('no room')
    return create(tag)
  }) as typeof page.document.createElement
  const handle = mountReplay(page.host, records(false))
  t.after(async () => { handle.destroy(); await page.close() })
  assert.ok(one(page.host, '[data-problem="render-failed"]'))
  assert.equal(one(page.host, '.argr-sim').textContent, LIVE)
})

test("the sample viewer's own heading makes no claim about opened files", () => {
  const html = viewerHtml()
  for (const tag of ['title', 'h1']) assert.doesNotMatch(html.match(new RegExp(`<${tag}>(.*?)</${tag}>`))![1]!, /simulat|fictional/i, tag)
  assert.match(html, /<label>Sample \(simulated, fictional\)/)
})
