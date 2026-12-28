import { readFileSync } from 'node:fs'
import { Window } from 'happy-dom'

export const root = new URL('..', import.meta.url)
export const bytes = (path: string) => readFileSync(new URL(path, root))
export const read = (path: string) => readFileSync(new URL(path, root), 'utf8')

export const FOLDERS = ['seed', 'v1/complete', 'v1/incomplete'] as const
/** A fresh mutable copy of one vendored example. */
export const example = (folder: (typeof FOLDERS)[number] = 'v1/incomplete'): { report: any; replay: any } => ({
  report: JSON.parse(read(`fixtures/${folder}/report.json`)),
  replay: JSON.parse(read(`fixtures/${folder}/replay.json`)),
})

export function dom() {
  const window = new Window()
  const document = window.document as unknown as Document
  const host = document.createElement('div')
  document.body.append(host)
  return { window, document, host, win: document.defaultView!, close: () => window.happyDOM.close() }
}

export const all = <T extends Element = HTMLElement>(within: ParentNode, selector: string): T[] => [...within.querySelectorAll<T>(selector)]
export const one = <T extends Element = HTMLElement>(within: ParentNode, selector: string): T => {
  const found = within.querySelector<T>(selector)
  if (!found) throw new Error(`Nothing matches ${selector}`)
  return found
}
