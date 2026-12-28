/**
 * Builds the sample viewer as one HTML file that opens from disk. Browsers do not load modules
 * from file URLs, so the sources are stripped of types and joined into one classic script.
 */
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const root = new URL('..', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')
const json = (path: string): any => JSON.parse(read(path))

/** Dependency order. */
const MODULES = ['squadron', 'text', 'model', 'debrief', 'playback', 'styles', 'dom', 'mount']

function wrap(name: string): string {
  const exported: string[] = []
  const code = stripTypeScriptTypes(read(`src/${name}.ts`))
    .replace(/^import\s*\{([^}]*)\}\s*from\s*'\.\/(\w+)\.ts'$/gm, (_, names: string, from: string) => `const {${names}} = modules.${from}`)
    .replace(/^export (const|function) (\w+)/gm, (_, kind: string, id: string) => { exported.push(id); return `${kind} ${id}` })
  if (/^(import|export)\b/m.test(code)) throw new Error(`src/${name}.ts has an import or export the viewer build cannot join`)
  return `modules.${name} = (() => {\n${code.replace(/[ \t]+$/gm, '')}\nreturn { ${exported.join(', ')} }\n})()`
}

/** A deliberately broken copy, to show how problems appear. */
function damaged() {
  const report = json('fixtures/v1/incomplete/report.json')
  const replay = json('fixtures/v1/incomplete/replay.json')
  report.findings[0].title = '<img src=x onerror="alert(1)"> markup stays text'
  report.findings[1].detail = undefined
  report.findings[2].evidence.push('ev-not-there')
  replay.events[2].findings = ['finding-unknown']
  replay.events.push(replay.events[0])
  replay.events.splice(1, 0, replay.events.splice(4, 1)[0])
  return { report, replay }
}

export function viewerHtml(): string {
  const sample = (folder: string) => ({ report: json(`fixtures/${folder}/report.json`), replay: json(`fixtures/${folder}/replay.json`) })
  const samples = {
    'Complete example': sample('v1/complete'),
    'Incomplete example': sample('v1/incomplete'),
    'Seed example (minimal report)': sample('seed'),
    'Damaged records (shows the problem state)': damaged(),
  }
  const data = JSON.stringify(samples).replace(/</g, '\\u003c')
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ARGYNE replay sample viewer (simulated)</title>
<style>
html{background:#050912;color:#eaf3f9;color-scheme:dark}
body{margin:0 auto;max-width:60rem;padding:8px;font:15px/1.5 system-ui,sans-serif}
h1{font-size:1.1rem}
label{display:block;margin:8px 0}
select,input{font:inherit;max-width:100%}
</style>
</head>
<body>
<h1>ARGYNE replay sample viewer · simulated data, fictional project</h1>
<label>Sample <select id="sample"></select></label>
<details>
<summary>Open your own files (read locally, sent nowhere)</summary>
<label>report.json <input type="file" id="report" accept=".json,application/json"></label>
<label>replay.json <input type="file" id="replay" accept=".json,application/json"></label>
<p id="file-status" role="status"></p>
</details>
<p id="selected" role="status"></p>
<main id="host"></main>
<script type="application/json" id="data">${data}</script>
<script>
'use strict'
const modules = {}
${MODULES.map(wrap).join('\n')}
const samples = JSON.parse(document.getElementById('data').textContent)
const select = document.getElementById('sample')
const selected = document.getElementById('selected')
const status = document.getElementById('file-status')
for (const name of Object.keys(samples)) select.append(Object.assign(document.createElement('option'), { value: name, textContent: name }))
select.selectedIndex = 0
let records = samples[select.value]
const replay = modules.mount.mountReplay(document.getElementById('host'), {
  ...records,
  onSelectFinding: (id) => { selected.textContent = 'onSelectFinding received: ' + id },
})
const show = (next) => { records = next; selected.textContent = ''; replay.update(records) }
const inputs = { report: document.getElementById('report'), replay: document.getElementById('replay') }
/** The newest choice for each file. An older one that finishes later is dropped. */
const turn = { report: 0, replay: 0 }
/** Names of the chosen files that are on screen. */
let chosen = {}
select.addEventListener('change', () => {
  for (const key in inputs) { turn[key]++; inputs[key].value = '' }
  chosen = {}
  status.textContent = ''
  show(samples[select.value])
})
for (const key in inputs) {
  inputs[key].addEventListener('change', async (event) => {
    const file = event.target.files[0]
    if (!file) return
    const mine = ++turn[key]
    let parsed
    try {
      parsed = JSON.parse(await file.text())
    } catch {
      if (mine === turn[key]) status.textContent = file.name + ' is not readable JSON. Nothing was changed.'
      return
    }
    if (mine !== turn[key]) return
    chosen[key] = file.name
    // Read records only now: the other file may have arrived in the meantime.
    show({ ...records, [key]: parsed })
    status.textContent = 'Showing ' + Object.keys(inputs).filter((k) => chosen[k]).map((k) => chosen[k] + ' as the ' + k).join(' and ') + '.'
  })
}
</script>
</body>
</html>
`
}
