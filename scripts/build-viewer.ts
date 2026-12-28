import { writeFileSync } from 'node:fs'
import { viewerHtml } from './viewer.ts'

const target = new URL('../examples/viewer.html', import.meta.url)
writeFileSync(target, viewerHtml())
console.log(`Wrote ${target.pathname}. Open it in a browser.`)
