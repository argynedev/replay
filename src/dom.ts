/** Elements are built with text nodes and attributes only. Record text is never parsed as markup. */
import { SHAPE_PATHS } from './squadron.ts'
import type { Shape } from './types.ts'

/** Lists are passed as arrays. Spreading a long one into arguments overflows the stack. */
export type Child = Node | string | null | false | undefined | Child[]

export function makeDom(doc: Document) {
  function fill(parent: Node, child: Child): void {
    if (Array.isArray(child)) {
      for (const item of child) fill(parent, item)
    } else if (child !== null && child !== false && child !== undefined) {
      parent.appendChild(typeof child === 'string' ? doc.createTextNode(child) : child)
    }
  }
  function h<K extends keyof HTMLElementTagNameMap>(
    tag: K, attrs: Record<string, string> = {}, ...children: Child[]
  ): HTMLElementTagNameMap[K] {
    const element = doc.createElement(tag)
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value)
    for (const child of children) fill(element, child)
    return element
  }
  function shape(kind: Shape): SVGSVGElement {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
    for (const [name, value] of [['class', 'argr-shape'], ['viewBox', '0 0 24 24'], ['aria-hidden', 'true'], ['focusable', 'false'], ['data-shape', kind], ['overflow', 'visible']] as const) {
      svg.setAttribute(name, value)
    }
    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', SHAPE_PATHS[kind])
    svg.append(path)
    return svg
  }
  return { h, fill, shape }
}
