import type { Shape } from './types.ts'

/** The launch squadron. Every OWL is the same mint green and is told apart by name, number and shape. */
export const SQUADRON: readonly { callsign: string; number: string; shape: Shape }[] = [
  { callsign: 'SENTINEL', number: 'OWL-01', shape: 'triangle' },
  { callsign: 'CORTEX', number: 'OWL-02', shape: 'circle' },
  { callsign: 'ORIGIN', number: 'OWL-03', shape: 'square' },
  { callsign: 'MIRROR', number: 'OWL-04', shape: 'diamond' },
  { callsign: 'NEXUS', number: 'OWL-05', shape: 'pentagon' },
  { callsign: 'DELTA', number: 'OWL-06', shape: 'hexagon' },
]

/** SVG path on a 24 by 24 grid. A callsign outside the squadron gets the star. */
export const SHAPE_PATHS: Readonly<Record<Shape, string>> = {
  triangle: 'M12 2 22 21 2 21Z',
  circle: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 1 0 0-19Z',
  square: 'M3.5 3.5H20.5V20.5H3.5Z',
  diamond: 'M12 1 23 12 12 23 1 12Z',
  pentagon: 'M12 1.8 22.5 9.4 18.5 21.6H5.5L1.5 9.4Z',
  hexagon: 'M6.5 2.5H17.5L23 12 17.5 21.5H6.5L1 12Z',
  star: 'M12 1 14.6 9.4 23 12 14.6 14.6 12 23 9.4 14.6 1 12 9.4 9.4Z',
}
