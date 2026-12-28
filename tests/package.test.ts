import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { test } from 'node:test'
import { Script } from 'node:vm'
import { viewerHtml } from '../scripts/viewer.ts'
import { dom, one, read, root } from './helpers.ts'

const sources = readdirSync(new URL('src/', root)).map((name) => ({ name, code: read(`src/${name}`) }))

test('the package has no runtime dependencies and imports only its own sources', () => {
  assert.equal(JSON.parse(read('package.json')).dependencies, undefined)
  for (const { name, code } of sources) {
    for (const [, from] of code.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) assert.match(from!, /^\.\/[\w-]+\.ts$/, `${name} imports ${from}`)
  }
})

test('nothing is parsed as markup or evaluated', () => {
  for (const { name, code } of sources) assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, name)
})

test('no claim of certification or AI', () => {
  const text = sources.map((s) => s.code).join('\n')
  assert.doesNotMatch(text, /\bAI\b|artificial intelligence|machine learning|language model/)
  assert.doesNotMatch(text, /certified (as )?safe|guaranteed|verified safe/i)
})

test('the committed viewer matches the sources', () => {
  assert.equal(read('examples/viewer.html'), viewerHtml(), 'run: npm run viewer')
})

test('the viewer script runs and switches samples', async (t) => {
  const page = dom()
  t.after(() => page.close())
  const html = viewerHtml()
  const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script type='))
  page.document.body.innerHTML = `${body}<script type="application/json" id="data"></script>`
  one(page.document, '#data').textContent = html.match(/id="data">([\s\S]*?)<\/script>/)![1]!
  const script = html.match(/<script>\n([\s\S]*?)<\/script>/)![1]!
  new Script(`(function (window, document) {\n${script}\n})`).runInThisContext()(page.win, page.document)
  const count = () => one(page.document, '[data-count="findings"] strong').textContent
  assert.equal(count(), '7')
  const select = one<HTMLSelectElement>(page.document, '#sample')
  select.value = 'Damaged records (shows the problem state)'
  select.dispatchEvent(new (page.win as any).Event('change'))
  assert.ok(one(page.document, '[data-problem="unknown-finding"]'))
  assert.equal(page.document.querySelector('#host img'), null)
})
