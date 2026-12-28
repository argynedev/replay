import assert from 'node:assert/strict'
import { test } from 'node:test'
import { opened, play, rate, revealed, seek, step, tick } from '../src/playback.ts'

test('opens complete and plays from the start', () => {
  assert.deepEqual(opened(36), { time: 36, playing: false })
  assert.deepEqual(play(opened(36), 36), { time: 0, playing: true })
  assert.deepEqual(play({ time: 12, playing: false }, 36), { time: 12, playing: true })
  assert.equal(play(opened(0), 0).playing, false)
})

test('ticks to the end and stops there', () => {
  assert.deepEqual(tick({ time: 35, playing: true }, 5, 36), { time: 36, playing: false })
  assert.deepEqual(tick({ time: 1, playing: false }, 5, 36), { time: 1, playing: false })
  assert.equal(rate(36), 1)
  assert.equal(rate(900), 20)
})

test('steps between event times and stays at the ends', () => {
  const times = [12, 0, 6, null, 6]
  assert.equal(step({ time: 0, playing: true }, times, 1).time, 6)
  assert.equal(step({ time: 6, playing: false }, times, -1).time, 0)
  assert.equal(step({ time: 0, playing: false }, times, -1).time, 0)
  assert.equal(step({ time: 12, playing: false }, times, 1).time, 12)
})

test('seek clamps, and an event without a time is always shown', () => {
  assert.equal(seek(-4, 36).time, 0)
  assert.equal(seek(400, 36).time, 36)
  assert.equal(seek(Number.NaN, 36).time, 0)
  assert.equal(revealed(null, 0), true)
  assert.equal(revealed(6, 5), false)
})
