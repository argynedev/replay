/** Damaged records must not make the model, the page or the debrief much larger than the records. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildModel, debriefText, mountReplay } from '../src/index.ts'
import { all, dom, example, one } from './helpers.ts'

const size = (records: unknown) => JSON.stringify(records).length
const longest = (texts: string[]) => texts.reduce((max, text) => Math.max(max, text.length), 0)

function mounted(t: TestContext, records: { report: any; replay: any }) {
  const page = dom()
  const selected: string[] = []
  const handle = mountReplay(page.host, { ...records, onSelectFinding: (id) => selected.push(id) })
  t.after(async () => { handle.destroy(); await page.close() })
  // The text of the page without its style sheet.
  const written = () => [...one(page.host, '.argr').children].filter((c) => c.tagName !== 'STYLE').map((c) => c.textContent).join('')
  return { ...page, selected, written }
}

test('at most 100 problems are listed, with a count of the rest', (t) => {
  const records = example('v1/complete')
  for (let i = 0; i < 500; i++) records.report.findings[0].evidence.push(`x${i}`)
  records.replay.missionId = 'another'
  const model = buildModel(records.report, records.replay)
  assert.equal(model.problems.length, 100)
  assert.equal((model as any).problemsNotListed, 401)
  assert.ok(model.problems.some((p) => p.code === 'mission-mismatch'), 'each kind of problem stays listed')
  assert.match(debriefText(model), /401 more problems are not listed/)
  const m = mounted(t, records)
  assert.equal(all(m.host, '[data-problem]').length, 100)
  assert.match(one(m.host, '.argr-problems').textContent!, /\(501\)[\s\S]*401 more problems are not listed/)
})

test('a long id is shortened in messages and on the page, and passed on whole', (t) => {
  const records = example('v1/complete')
  const id = 'f'.repeat(100_000)
  records.report.findings[0].id = id
  for (let i = 0; i < 50; i++) records.report.findings[0].evidence.push('x'.repeat(2000) + i)
  const model = buildModel(records.report, records.replay)
  assert.ok(longest(model.problems.map((p) => p.message)) < 600)
  const m = mounted(t, records)
  one<HTMLButtonElement>(m.host, '[data-finding="f0"]').click()
  assert.ok(m.written().length < 60_000, String(m.written().length))
  assert.ok(longest(all(m.host, '*').flatMap((e) => [...e.attributes].map((a) => a.value))) < 1000)
  assert.deepEqual(m.selected, [id])
})

test('long names are shortened wherever they are repeated', (t) => {
  const records = example('v1/complete')
  const agent = 'A'.repeat(100_000)
  records.report.findings[0].agent = agent
  records.report.evidence[0].path = 'p'.repeat(100_000)
  records.report.evidence[0].release = 'r'.repeat(100_000)
  records.report.evidence[0].pointer = '/'.repeat(100_000)
  records.report.missionId = records.replay.missionId = 'm'.repeat(100_000)
  const model = buildModel(records.report, records.replay)
  assert.ok(longest(model.problems.map((p) => p.message)) < 600)
  assert.ok(debriefText(model).length < 30_000, String(debriefText(model).length))
  assert.ok(mounted(t, records).written().length < 80_000)
})

test('evidence cited many times is not written out many times', (t) => {
  const records = example('v1/complete')
  records.report.evidence[0].excerpt = 'e'.repeat(10_000)
  const [finding] = records.report.findings
  finding.evidence = Array.from({ length: 500 }, () => finding.evidence[0])
  for (let i = 0; i < 200; i++) records.report.findings.push({ ...finding, id: `extra-${i}`, evidence: [finding.evidence[0]] })
  const model = buildModel(records.report, records.replay)
  assert.equal(model.findings[0]!.evidence.length, 1)
  assert.ok(model.problems.some((p) => p.code === 'duplicate-reference'))
  const text = debriefText(model)
  assert.ok(text.length < size(records) * 2, `${text.length} from ${size(records)}`)
  const m = mounted(t, records)
  assert.ok(m.written().length < size(records) * 4)
  one<HTMLButtonElement>(m.host, '[data-finding="f0"]').click()
  assert.ok(one(m.host, 'dialog').textContent!.includes('e'.repeat(10_000)), 'the dialog still has the whole excerpt')
})

test('a check listed by many events is shown once', () => {
  const records = example('v1/complete')
  records.report.assessments[0].check = 'c'.repeat(10_000)
  for (let i = 0; i < 200; i++) records.replay.events.push({ second: 40 + i, agent: 'SENTINEL', findings: [], assessments: ['check-interface'] })
  const model = buildModel(records.report, records.replay)
  assert.equal(model.events.flatMap((e) => e.assessments).filter((a) => a.id === 'check-interface').length, 1)
  assert.ok(model.problems.some((p) => p.code === 'repeated-assessment'))
})

for (const [kind, what, expected] of [
  ['ids', 'a small file with a long id and many bad references', (out: any) => out.kept === 100 && out.ratio < 3],
  ['shared', 'the same records given again, with a long excerpt cited often', (out: any) => out.time === '0'],
  ['paths', 'a long path cited often and shown whole in the dialog', (out: any) => out.whole === true],
] as const) {
  test(`${what} stays within a small heap`, () => {
    const child = fileURLToPath(new URL('bounds-child.ts', import.meta.url))
    const run = spawnSync(process.execPath, ['--max-old-space-size=256', child, kind], { encoding: 'utf8', timeout: 120000 })
    assert.equal(run.status, 0, run.stderr.split('\n').filter((line) => /heap|Error/.test(line)).slice(0, 3).join('\n'))
    assert.ok(expected(JSON.parse(run.stdout)), run.stdout)
  })
}
