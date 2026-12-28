/** Behaviour with unusual records, keyboard and pointer use, and the sample viewer's own-file inputs. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { viewerHtml } from '../scripts/viewer.ts'
import { buildModel, debriefText, mountReplay, type MountOptions } from '../src/index.ts'
import { visible } from '../src/text.ts'
import { all, dom, example, one } from './helpers.ts'

function mounted(t: TestContext, options: Partial<MountOptions> = {}) {
  const page = dom()
  const handle = mountReplay(page.host, { ...example(), reducedMotion: false, ...options })
  t.after(async () => { handle.destroy(); await page.close() })
  const control = (name: string) => one<HTMLButtonElement>(page.host, `[data-control="${name}"]`)
  const fire = (target: Element, type: string) => target.dispatchEvent(new (page.win as any).MouseEvent(type, { bubbles: true, cancelable: true }))
  const range = () => one<HTMLInputElement>(page.host, 'input[type="range"]')
  const live = () => one(page.host, '[aria-live]').textContent!
  return { ...page, handle, control, fire, range, live }
}

// Scenarios
const scenarios = [{ role: 'user', action: 'mint', expected: false, observed: false }, { role: 'user', action: 'burn', expected: false, observed: true }]
const withScenarios = (status: 'assessed' | 'not_assessed' | null) => {
  const records = example('v1/complete')
  records.report.scenarios = scenarios
  if (status) records.report.assessments.push({ id: 'mission.scenarios', agent: 'SENTINEL', check: 'Compare scenarios', status, reason: 'Stated reason.' })
  return records
}

test('scenarios the report did not compare get no verdict', (t) => {
  const records = withScenarios('not_assessed')
  const text = debriefText(buildModel(records.report, records.replay))
  assert.match(text, /user, mint: expected refused, observed refused\. Supplied, not compared\./)
  assert.match(text, /user, burn: expected refused, observed allowed\. Supplied, not compared\./)
  assert.doesNotMatch(text, /As expected|MISMATCH/)
  const m = mounted(t, records)
  assert.doesNotMatch(one(m.host, '.argr').textContent!, /As expected|MISMATCH/)
  assert.match(one(m.host, '[data-section="scenarios"]').textContent!, /Supplied, not compared/)
})

test('scenarios are compared when the report assessed them or says nothing about it', () => {
  for (const status of [null, 'assessed'] as const) {
    const records = withScenarios(status)
    const text = debriefText(buildModel(records.report, records.replay))
    assert.match(text, /As expected/)
    assert.match(text, /MISMATCH/)
  }
})

// Coverage that the records do not support
const unsupported: [string, (report: any) => void][] = [
  ['an empty assessments list', (r) => { r.assessments = [] }],
  ['an assessments list that is not a list', (r) => { r.assessments = 'all' }],
  ['a failed run', (r) => { r.agents[1].status = 'failed' }],
  ['a run without a status', (r) => { delete r.agents[1].status }],
  ['an unreadable assessment', (r) => { r.assessments.push(null) }],
  ['an unreadable run', (r) => { r.agents.push(null) }],
  ['a run list that is not a list', (r) => { r.agents = {} }],
]
for (const [what, damage] of unsupported) {
  test(`${what} is not complete coverage`, () => {
    const { report, replay } = example('v1/complete')
    replay.events.forEach((event: any) => { delete event.assessments })
    damage(report)
    const model = buildModel(report, replay)
    assert.equal(model.coverage, 'partial')
    assert.doesNotMatch(model.coverageNote, /Every check listed in this report was assessed/)
    assert.ok(model.problems.length > 0)
  })
}

// Focus on playback buttons
test('a button that becomes unavailable keeps the focus and does nothing', (t) => {
  const m = mounted(t)
  m.control('restart').click()
  for (const [name, presses] of [['next', 6], ['previous', 6], ['all', 1]] as const) {
    const button = m.control(name)
    if (name === 'all') m.control('restart').click()
    button.focus()
    for (let i = 0; i < presses; i++) button.click()
    assert.equal(button.getAttribute('aria-disabled'), 'true', name)
    assert.equal(button.disabled, false, `${name} must stay focusable`)
    assert.equal(m.document.activeElement, button, name)
    const before = m.range().value
    button.click()
    assert.equal(m.range().value, before, name)
  }
})

test('focus leaves Play before it is hidden', (t) => {
  const m = mounted(t)
  m.control('play').focus()
  m.handle.update({ reducedMotion: true })
  assert.equal(m.control('play').hidden, true)
  const active = m.document.activeElement as HTMLElement
  assert.ok(['next', 'previous'].includes(active.dataset['control']!), active.outerHTML)
  assert.notEqual(active.getAttribute('aria-disabled'), 'true')
})

// Events that share a second
test('every event of a second is marked and announced', (t) => {
  const records = example('v1/complete')
  records.replay.events[1].second = 0
  records.replay.events[2].second = 0
  const m = mounted(t, records)
  const together = () => {
    assert.equal(all(m.host, '.argr-events>li.argr-current').length, 3)
    for (const name of ['DELTA', 'SENTINEL', 'NEXUS']) assert.ok(m.live().includes(name), `${name} in "${m.live()}"`)
  }
  m.control('restart').click()
  together()
  m.control('next').click()
  assert.equal(all(m.host, '.argr-events>li.argr-current').length, 1)
  m.control('previous').click()
  together()
})

// Closing the dialog with the pointer
test('only a press and release outside the dialog closes it', (t) => {
  const m = mounted(t)
  one<HTMLButtonElement>(m.host, '[data-finding]').click()
  const dialog = one<HTMLDialogElement>(m.host, 'dialog')
  const inside = one(dialog, 'dd')
  const gesture = (down: Element, up: Element) => { m.fire(down, 'pointerdown'); m.fire(up, 'pointerup'); m.fire(dialog, 'click') }
  gesture(inside, dialog)
  assert.equal(dialog.open, true, 'selecting text and releasing outside')
  gesture(dialog, inside)
  assert.equal(dialog.open, true, 'pressing outside and releasing inside')
  gesture(dialog, dialog)
  assert.equal(dialog.open, false, 'pressing and releasing outside')
})

// Fractional event times
test('the slider ends where the replay ends', (t) => {
  const records = example('v1/complete')
  records.replay.events.forEach((event: any) => { event.second += 0.5 })
  assert.equal(buildModel(records.report, records.replay).duration, 37)
  const m = mounted(t, records)
  assert.equal(m.range().getAttribute('max'), '37')
})

// Hidden characters that are marked, as inclusive ranges. README.md lists the same set.
const MARKED: [number, number][] = [
  [0x0000, 0x0008], [0x000b, 0x001f], [0x007f, 0x009f], [0x00ad, 0x00ad], [0x034f, 0x034f], [0x061c, 0x061c],
  [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180b, 0x180e], [0x200b, 0x200b], [0x200e, 0x200f], [0x2028, 0x202e],
  [0x2060, 0x2069], [0x2800, 0x2800], [0x3164, 0x3164], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xfff9, 0xfffb],
  [0xe0000, 0xe007f], [0xe0100, 0xe01ef],
]
test('exactly the listed hidden characters are marked', () => {
  const wrong: string[] = []
  for (let code = 0; code <= 0x10ffff; code++) {
    if (code >= 0xd800 && code <= 0xdfff) continue
    const char = String.fromCodePoint(code)
    const expected = MARKED.some(([from, to]) => code >= from && code <= to)
    if ((visible(char) !== char) !== expected) wrong.push(`U+${code.toString(16).toUpperCase().padStart(4, '0')}`)
  }
  assert.deepEqual(wrong, [])
  assert.equal(visible('a\u200C\u200D\uFE0Fb'), 'a\u200C\u200D\uFE0Fb')
})

// The sample viewer's file inputs
function viewer(t: TestContext) {
  const page = dom()
  t.after(() => page.close())
  const html = viewerHtml()
  page.document.body.innerHTML = `${html.slice(html.indexOf('<body>') + 6, html.indexOf('<script type='))}<script type="application/json" id="data"></script>`
  one(page.document, '#data').textContent = html.match(/id="data">([\s\S]*?)<\/script>/)![1]!
  const script = html.match(/<script>\n([\s\S]*?)<\/script>/)![1]!
  new Function('window', 'document', script)(page.win, page.document)
  const event = (type: string) => new (page.win as any).Event(type)
  const choose = (key: 'report' | 'replay', name: string, content: unknown, delay: number) => {
    const input = one<HTMLInputElement>(page.document, `#${key}`)
    const text = () => new Promise<string>((done) => setTimeout(() => done(typeof content === 'string' ? content : JSON.stringify(content)), delay))
    Object.defineProperty(input, 'files', { configurable: true, value: [{ name, text }] })
    input.dispatchEvent(event('change'))
  }
  const sample = (index: number) => {
    const select = one<HTMLSelectElement>(page.document, '#sample')
    select.selectedIndex = index
    select.dispatchEvent(event('change'))
  }
  const status = () => one(page.document, '#file-status').textContent!
  const meta = () => one(page.document, '.argr').textContent!
  const wait = () => new Promise((done) => setTimeout(done, 150))
  return { ...page, choose, sample, status, meta, wait }
}

test('two files read at once are both kept', async (t) => {
  const v = viewer(t)
  const records = example()
  v.choose('report', 'my-report.json', records.report, 80)
  v.choose('replay', 'my-replay.json', records.replay, 20)
  await v.wait()
  assert.equal(all(v.document, '[data-problem]').length, 0)
  assert.equal(one(v.document, '[data-count="events"] strong').textContent, '6')
  assert.match(v.status(), /my-report\.json as the report/)
  assert.match(v.status(), /my-replay\.json as the replay/)
})

test('the file message follows what is shown', async (t) => {
  const v = viewer(t)
  v.choose('replay', 'my-replay.json', example('v1/complete').replay, 0)
  await v.wait()
  v.sample(2)
  assert.equal(v.status(), '')
  v.choose('report', 'bad.json', '{nope', 0)
  await v.wait()
  assert.match(v.status(), /bad\.json is not readable JSON\. Nothing was changed\./)
})

test('a file still being read does not replace a newer choice', async (t) => {
  const v = viewer(t)
  v.choose('report', 'older.json', example('seed').report, 60)
  v.choose('report', 'newer.json', example('v1/incomplete').report, 10)
  await v.wait()
  assert.match(v.meta(), /example-v1-incomplete/)
  v.choose('report', 'pending.json', example('seed').report, 60)
  v.sample(0)
  await v.wait()
  assert.match(v.meta(), /example-v1-complete/)
  assert.equal(v.status(), '')
})

// A render that fails (a long report is covered in large.test.ts, in its own process)
function failingRender(page: ReturnType<typeof dom>) {
  const create = page.document.createElement.bind(page.document)
  const fail = { on: false }
  page.document.createElement = ((tag: string) => {
    if (fail.on && tag === 'input') throw new RangeError('Maximum call stack size exceeded')
    return create(tag)
  }) as typeof page.document.createElement
  return fail
}
const cleanFailure = (host: Element) => {
  assert.equal(all(host, '.argr').length, 1)
  assert.match(one(host, '.argr-sim').textContent!, /SIMULATION/)
  assert.ok(one(host, '[data-problem="render-failed"]'))
  assert.equal(all(host, 'button, [data-finding], [data-count]').length, 0)
}

test('a first render that fails leaves a stated problem, not an empty region', async (t) => {
  const page = dom()
  t.after(() => page.close())
  failingRender(page).on = true
  const handle = mountReplay(page.host, example())
  cleanFailure(page.host)
  handle.destroy()
  assert.equal(page.host.childElementCount, 0)
})

test('an update that fails to render does not keep the previous mission', (t) => {
  const page = dom()
  const fail = failingRender(page)
  const handle = mountReplay(page.host, example())
  t.after(async () => { handle.destroy(); await page.close() })
  fail.on = true
  handle.update(example('v1/complete'))
  cleanFailure(page.host)
  assert.doesNotMatch(page.host.textContent!, /example-v1-incomplete/)
  fail.on = false
  handle.update(example('v1/complete'))
  assert.equal(one(page.host, '[data-count="findings"] strong').textContent, '7')
})
