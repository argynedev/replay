/** The time slider moves in whole seconds, but must show its limits only at the exact start and end. */
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { mountReplay } from '../src/index.ts'
import * as playback from '../src/playback.ts'
import { dom, example, one } from './helpers.ts'

const shown = (time: number, duration: number): number => (playback as any).sliderValue(time, duration)

test('a time near a limit is not shown on the limit', () => {
  assert.equal(shown(35.7, 36), 35)
  assert.equal(shown(0.4, 36), 1)
  assert.equal(shown(0, 36), 0)
  assert.equal(shown(36, 36), 36)
  assert.equal(shown(17.4, 36), 17)
})

test('very short replays keep the limits exact', () => {
  assert.equal(shown(0, 0), 0)
  assert.equal(shown(0, 1), 0)
  assert.equal(shown(1, 1), 1)
  for (const time of [0.2, 0.5, 0.8]) assert.equal(shown(time, 1), time)
  // With no whole second between the limits, the slider cannot be held to whole seconds.
  assert.equal((playback as any).sliderStep(1), 'any')
  assert.equal((playback as any).sliderStep(36), '1')
})

function mounted(t: TestContext, records = example('v1/complete')) {
  const page = dom()
  const timers: (() => void)[] = []
  const win = page.win as any
  win.setInterval = (run: () => void) => timers.push(run)
  win.clearInterval = () => { timers.length = 0 }
  const handle = mountReplay(page.host, { ...records, reducedMotion: false })
  t.after(async () => { handle.destroy(); await page.close() })
  const range = one<HTMLInputElement>(page.host, 'input[type="range"]')
  const press = (name: string) => one<HTMLButtonElement>(page.host, `[data-control="${name}"]`).click()
  const drag = (value: number) => { range.value = String(value); range.dispatchEvent(new (page.win as any).Event('input')) }
  const tick = (times: number) => { for (let i = 0; i < times; i++) [...timers].forEach((run) => run()) }
  return { range, press, drag, tick }
}

test('paused in the last half second, the slider is short of the end', (t) => {
  const m = mounted(t)
  m.drag(35)
  m.press('play')
  m.tick(7)
  m.press('play')
  assert.equal(m.range.value, '35')
})

test('just after the start, the slider is past the start', (t) => {
  const records = example('v1/complete')
  records.replay.events.forEach((event: any, i: number) => { event.second = i * 6 + 0.4 })
  const m = mounted(t, records)
  m.press('restart')
  m.press('next')
  assert.equal(m.range.value, '1')
})

test('a replay without times has a slider at zero that is off', (t) => {
  const records = example('v1/complete')
  records.replay.events = []
  records.replay.events.push({ agent: 'DELTA', findings: [] })
  const m = mounted(t, records)
  assert.equal(m.range.value, '0')
  assert.equal(m.range.disabled, true)
})
