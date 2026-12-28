import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { mountReplay, type MountOptions } from '../src/index.ts'
import { all, dom, example, one } from './helpers.ts'

function mounted(t: TestContext, options: Partial<MountOptions> = {}) {
  const page = dom()
  const timers = new Map<number, () => void>()
  let nextTimer = 0
  const win = page.win as any
  win.setInterval = (run: () => void) => { timers.set(++nextTimer, run); return nextTimer }
  win.clearInterval = (id: number) => { timers.delete(id) }
  const selected: string[] = []
  const handle = mountReplay(page.host, { ...example(), onSelectFinding: (id) => selected.push(id), reducedMotion: false, ...options })
  t.after(async () => { handle.destroy(); await page.close() })
  const control = (name: string) => one<HTMLButtonElement>(page.host, `[data-control="${name}"]`)
  const press = (target: Element, key: string, shiftKey = false) =>
    target.dispatchEvent(new (page.win as any).KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
  const tickAll = (times: number) => { for (let i = 0; i < times; i++) [...timers.values()].forEach((run) => run()) }
  const counted = (name: string) => one(page.host, `[data-count="${name}"] strong`).textContent
  const dialog = () => one<HTMLDialogElement>(page.host, 'dialog')
  return { ...page, handle, selected, timers, control, press, tickAll, counted, dialog }
}

test('shows the simulation label, counts, lanes, groups and sections', (t) => {
  const m = mounted(t)
  assert.match(one(m.host, '.argr-sim').textContent!, /SIMULATION/)
  assert.equal(m.counted('findings'), '5')
  assert.equal(m.counted('not-assessed'), '2')
  assert.equal(all(m.host, '.argr-lane').length, 6)
  assert.equal(all(m.host, '.argr-owl [data-shape]').length, 6, 'every OWL marker carries its shape')
  assert.equal(new Set(all(m.host, '.argr-lane .argr-owlname [data-shape]').map((s) => s.getAttribute('data-shape'))).size, 6)
  for (const lane of all(m.host, '.argr-lane')) assert.match(one(lane, '.argr-owlname').textContent!, /^[A-Z]+OWL-0\d$/)
  assert.equal(all(m.host, '[data-context="owl"]').length, 5)
  assert.equal(all(m.host, '[data-group="SENTINEL"] [data-finding]').length, 2)
  assert.match(one(m.host, '[data-section="not-assessed"]').textContent!, /notes\.md/)
  assert.match(one(m.host, '[data-section="coverage"]').textContent!, /partial/)
  assert.match(one(m.host, '.argr-debrief').textContent!, /Release 1\.5\.0 declares preview\(\)/)
  assert.equal(all(m.host, '[data-problem]').length, 0)
})

test('selecting a finding opens the dialog with every detail and calls back', (t) => {
  const m = mounted(t)
  const button = one<HTMLButtonElement>(m.host, '[data-context="owl"][data-finding="f4"]')
  button.focus()
  button.click()
  const dialog = m.dialog()
  assert.equal(dialog.open, true)
  assert.deepEqual(m.selected, ['finding-changed-files'])
  const text = dialog.textContent!
  for (const part of ['DELTA', 'OWL-06', 'info', 'high', 'differ', 'Supply the head release notes', 'interface.json', 'roles.json', 'dependencies.json', 'notes.md', '1.4.0', '1.5.0']) {
    assert.ok(text.includes(part), part)
  }
  assert.equal(all(dialog, '[data-evidence]').length, 4)
  assert.equal(m.document.activeElement, m.control('close'))
  m.control('close').click()
  assert.equal(dialog.open, false)
  assert.equal(m.document.activeElement, button)
})

test('the keyboard stays in the dialog and Escape returns focus', (t) => {
  const m = mounted(t)
  const button = one<HTMLButtonElement>(m.host, '[data-context="timeline"]')
  button.click()
  const close = m.control('close')
  const body = one(m.dialog(), '.argr-dialogbody')
  m.press(close, 'Tab')
  assert.equal(m.document.activeElement, body)
  m.press(body, 'Tab')
  assert.equal(m.document.activeElement, close)
  m.press(close, 'Tab', true)
  assert.equal(m.document.activeElement, body)
  m.press(body, 'Escape')
  assert.equal(m.dialog().open, false)
  assert.equal(m.document.activeElement, button)
})

test('controls are native and labelled', (t) => {
  const m = mounted(t)
  for (const button of all(m.host, 'button')) assert.ok(button.getAttribute('aria-label') || button.textContent!.trim(), button.outerHTML)
  assert.equal(one(m.host, 'input[type="range"]').getAttribute('aria-label'), 'Replay time')
  assert.equal(all(m.host, '[tabindex]').every((e) => Number(e.getAttribute('tabindex')) <= 0), true)
  const root = one(m.host, '.argr')
  assert.ok(one(root, `#${root.getAttribute('aria-labelledby')}`))
  assert.match(one(m.host, '.argr-mark').getAttribute('aria-label')!, /OWL-0\d, 00:\d\d/)
})

test('opens complete, plays from the start, and stops its timer at the end', (t) => {
  const m = mounted(t)
  const upcoming = () => all(m.host, '.argr-events>li.argr-upcoming').length
  assert.equal(upcoming(), 0)
  assert.equal(m.timers.size, 0)
  m.control('play').click()
  assert.equal(m.control('play').textContent, 'Pause')
  assert.equal(upcoming(), 5)
  assert.equal(all(m.host, '.argr-events>li').length, 6, 'nothing is removed during playback')
  m.tickAll(70)
  assert.equal(upcoming(), 4)
  m.tickAll(400)
  assert.equal(upcoming(), 0)
  assert.equal(m.timers.size, 0)
  assert.equal(m.control('play').textContent, 'Play')
})

test('steps, seeks and announces', (t) => {
  const m = mounted(t)
  const value = () => one<HTMLInputElement>(m.host, 'input[type="range"]').value
  m.control('restart').click()
  assert.equal(value(), '0')
  assert.equal(m.control('previous').getAttribute('aria-disabled'), 'true')
  m.control('next').click()
  assert.equal(value(), '6')
  assert.match(one(m.host, '[aria-live]').textContent!, /SENTINEL OWL-01, 00:06/)
  m.control('all').click()
  assert.equal(value(), '36')
})

test('reduced motion removes playback and keeps stepping', (t) => {
  const m = mounted(t, { reducedMotion: true })
  assert.equal(m.control('play').hidden, true)
  assert.ok(one(m.host, '.argr').classList.contains('argr-still'))
  m.control('previous').click()
  assert.equal(m.timers.size, 0)
  m.handle.update({ reducedMotion: false })
  assert.equal(m.control('play').hidden, false)
  m.control('play').click()
  assert.equal(m.timers.size, 1)
  m.handle.update({ reducedMotion: true })
  assert.equal(m.timers.size, 0)
})

test('follows the system preference when the option is left out', (t) => {
  const page = dom()
  const listeners = new Set<() => void>()
  const query = { matches: true, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) }
  ;(page.win as any).matchMedia = () => query
  const handle = mountReplay(page.host, example())
  t.after(async () => { await page.close() })
  assert.equal(one<HTMLButtonElement>(page.host, '[data-control="play"]').hidden, true)
  query.matches = false
  listeners.forEach((f) => f())
  assert.equal(one<HTMLButtonElement>(page.host, '[data-control="play"]').hidden, false)
  handle.destroy()
  assert.equal(listeners.size, 0)
})

test('markup in records stays text', (t) => {
  const records = example()
  const markup = '<img src=x onerror="globalThis.pwned=1"><script>pwned()</script>'
  records.report.findings[0].title = markup
  records.report.findings[0].detail = markup
  records.report.evidence[0].excerpt = markup
  records.replay.events[0].label = markup
  records.replay.events[0].agent = markup
  const m = mounted(t, records)
  one<HTMLButtonElement>(m.host, '[data-finding="f0"]').click()
  assert.equal(all(m.host, 'img, script').length, 0)
  assert.ok(m.dialog().textContent!.includes(markup))
})

test('shows a problem state, including findings the replay leaves out', (t) => {
  const records = example()
  records.replay.events.splice(1, 1)
  records.replay.events[0].findings.push('ghost')
  const m = mounted(t, records)
  assert.ok(all(m.host, '[data-problem="unknown-finding"]').length === 1)
  assert.equal(all(m.host, '.argr-missing [data-finding]').length, 2)
  assert.equal(m.counted('findings'), '5')
  assert.match(m.host.textContent!, /Unknown finding ghost/)
})

test('with no report it shows the label and the problem, and nothing else', (t) => {
  const m = mounted(t, { report: null })
  assert.ok(one(m.host, '.argr-sim'))
  assert.ok(one(m.host, '[data-problem="report-missing"]'))
  assert.equal(all(m.host, 'button').length, 0)
})

test('update replaces records, and keeps the place when they are unchanged', (t) => {
  const m = mounted(t)
  m.control('restart').click()
  m.handle.update(example())
  assert.equal(one<HTMLInputElement>(m.host, 'input[type="range"]').value, '0')
  one<HTMLButtonElement>(m.host, '[data-finding]').click()
  m.handle.update(example('v1/complete'))
  assert.equal(m.counted('findings'), '7')
  assert.equal(all(m.host, 'dialog[open]').length, 0)
  assert.equal(all(m.host, '.argr').length, 1)
  const other: string[] = []
  m.handle.update({ onSelectFinding: (id) => other.push(id) })
  one<HTMLButtonElement>(m.host, '[data-finding]').click()
  assert.equal(other.length, 1)
  assert.equal(m.selected.length, 1)
})

test('destroy removes the page, the timer and the listeners, and is safe twice', (t) => {
  const m = mounted(t)
  const keep = m.document.createElement('p')
  m.host.prepend(keep)
  const button = one<HTMLButtonElement>(m.host, '[data-finding]')
  const playButton = m.control('play')
  playButton.click()
  assert.equal(m.timers.size, 1)
  m.handle.destroy()
  m.handle.destroy()
  assert.equal(m.timers.size, 0)
  assert.deepEqual([...m.host.children], [keep])
  button.click()
  playButton.click()
  m.handle.update(example('v1/complete'))
  assert.equal(m.timers.size, 0)
  assert.deepEqual(m.selected, [])
  assert.deepEqual([...m.host.children], [keep])
})

test('a callback may destroy the replay', (t) => {
  const m = mounted(t)
  m.handle.update({ onSelectFinding: () => m.handle.destroy() })
  one<HTMLButtonElement>(m.host, '[data-finding]').click()
  assert.equal(m.host.childElementCount, 0)
})

test('two replays on one page keep separate ids', (t) => {
  const m = mounted(t)
  const second = mountReplay(m.host, example('v1/complete'))
  const ids = all(m.host, '[id]').map((e) => e.id)
  assert.equal(new Set(ids).size, ids.length)
  second.destroy()
})
