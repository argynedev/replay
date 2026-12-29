import type { Shape } from './types.ts'

/** The launch squadron. Every OWL is drawn as the same mint blip and is told apart by name and number only. */
export const SQUADRON: readonly { callsign: string; number: string; shape: Shape }[] =
  ['SENTINEL', 'CORTEX', 'ORIGIN', 'MIRROR', 'NEXUS', 'DELTA']
    .map((callsign, i) => ({ callsign, number: `OWL-0${i + 1}`, shape: 'circle' }))

/** SVG path on a 24 by 24 grid. `circle` is the blip. A callsign outside the squadron gets `star`. */
export const SHAPE_PATHS: Readonly<Record<Shape, string>> = {
  triangle: 'M12 2 22 21 2 21Z',
  circle: 'M12 .5A11.5 11.5 0 1 1 12 23.5A11.5 11.5 0 1 1 12 .5Z',
  square: 'M3.5 3.5H20.5V20.5H3.5Z',
  diamond: 'M12 1 23 12 12 23 1 12Z',
  pentagon: 'M12 1.8 22.5 9.4 18.5 21.6H5.5L1.5 9.4Z',
  hexagon: 'M6.5 2.5H17.5L23 12 17.5 21.5H6.5L1 12Z',
  star: 'M12 1 14.6 9.4 23 12 14.6 14.6 12 23 9.4 14.6 1 12 9.4 9.4Z',
}
