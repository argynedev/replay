/** Timeline position as plain values. The page owns the timer. */
export interface Playback {
  time: number
  playing: boolean
}

/** A long mission is compressed so that playback takes at most this many seconds. */
export const LONGEST_PLAYBACK = 45

export const rate = (duration: number): number => Math.max(1, duration / LONGEST_PLAYBACK)

/** A replay opens complete, so everything can be read without playing it. */
export const opened = (duration: number): Playback => ({ time: duration, playing: false })

export function seek(time: number, duration: number): Playback {
  return { time: Number.isFinite(time) ? Math.min(Math.max(time, 0), duration) : 0, playing: false }
}

export function play(state: Playback, duration: number): Playback {
  return { time: state.time >= duration ? 0 : state.time, playing: duration > 0 }
}

export function tick(state: Playback, elapsed: number, duration: number): Playback {
  if (!state.playing) return state
  const time = Math.min(duration, state.time + Math.max(0, elapsed) * rate(duration))
  return { time, playing: time < duration }
}

/** Moves to the next or previous event time. Stays put at either end. */
export function step(state: Playback, times: (number | null)[], direction: 1 | -1): Playback {
  const sorted = [...new Set(times.filter((t) => t !== null))].sort((a, b) => a - b)
  const next = direction === 1 ? sorted.find((t) => t > state.time) : sorted.findLast((t) => t < state.time)
  return { time: next ?? state.time, playing: false }
}

/**
 * What the slider shows. A time between the limits never appears on a limit: a slider already at its
 * end sends nothing when asked to go there.
 */
export function sliderValue(time: number, duration: number): number {
  if (time <= 0) return 0
  if (time >= duration) return duration
  return duration < 2 ? time : Math.min(Math.max(Math.round(time), 1), duration - 1)
}

/** Whole seconds, unless there is no whole second between the limits. */
export const sliderStep = (duration: number): string => (duration > 0 && duration < 2 ? 'any' : '1')

export const revealed = (second: number | null, time: number): boolean => second === null || second <= time
