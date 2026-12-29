/** A report of version 2 is about one contract. The replay shows one entry and never speaks of two releases. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildModel, CONTRACT_LABEL, debriefText, LIVE_LABEL, mountReplay, SIMULATION_LABEL, simulationLabel } from '../src/index.ts'
import { all, dom, example, one } from './helpers.ts'

const RELEASE = '0xA11cE00000000000000000000000000000000001 read at 2026-12-29T07:05:12Z'
/** Made up. */
const records = (): { report: any; replay: any } => ({
  report: {
    version: 2, missionId: 'contract-1', service: 'AEGIS', simulation: false, coverage: 'partial',
    evidence: [{ id: 'ev-1', path: 'interface.json', release: RELEASE, pointer: '/0', excerpt: 'mint(address,uint256)' }],
    findings: [{ id: 'f-1', agent: 'SENTINEL', title: 'New tokens: mint(address,uint256)', evidence: ['ev-1'], detail: 'Only names were read.', impact: 'high', confidence: 'medium', recommendation: 'Read this function.' }],
    agents: [{ callsign: 'SENTINEL', version: '1.3.0', scope: 'One contract.', status: 'incomplete' }],
    assessments: [
      { id: 'sentinel.new-tokens', agent: 'SENTINEL', check: 'Look for new tokens', status: 'assessed', reason: 'One name was read.' },
      { id: 'sentinel.holders', agent: 'SENTINEL', check: 'Read who the owner is now', status: 'not_assessed', reason: 'It was not read.' },
    ],
    releases: { head: { release: RELEASE, digest: 'ab'.repeat(32) } },
  },
  replay: { missionId: 'contract-1', events: [{ second: 0, agent: 'SENTINEL', findings: ['f-1'], label: 'Names read', assessments: ['sentinel.new-tokens', 'sentinel.holders'] }] },
})

test('one entry, the contract, and no problem', () => {
  const { report, replay } = records()
  const model = buildModel(report, replay)
  assert.deepEqual(model.problems, [])
  assert.equal(model.contract, true)
  assert.deepEqual(model.releases, [{ side: 'Contract', release: RELEASE, digest: 'ab'.repeat(32) }])
  const text = debriefText(model)
  assert.ok(text.includes(`Contract ${RELEASE}, SHA-256 ${'ab'.repeat(32)}.`))
  assert.ok(text.includes(`interface.json, read from ${RELEASE}, at /0`))
  assert.ok(text.includes(CONTRACT_LABEL))
  assert.doesNotMatch(text, /\b(?:base|head|supplied|release|compared)\b/i)
})

test('the page and its dialog say the same', async (t) => {
  const page = dom()
  const handle = mountReplay(page.host, records())
  t.after(async () => { handle.destroy(); await page.close() })
  assert.equal(one(page.host, '.argr-sim').textContent, CONTRACT_LABEL)
  assert.ok(all(page.host, '.argr-meta').some((line) => line.textContent === `Contract ${RELEASE} · SHA-256 ${'ab'.repeat(32)}`))
  one(page.host, '[data-finding]').click()
  assert.ok(all(page.host, 'dialog dt').some((term) => term.textContent === 'Read from'))
  assert.doesNotMatch(one(page.host, '.argr').textContent!.replace(one(page.host, 'style').textContent!, ''), /\b(?:base|head|supplied|release|compared)\b/i)
})

test('the label: a contract only if the report says so, and a simulation stays one', () => {
  assert.equal(simulationLabel(false, true), CONTRACT_LABEL)
  assert.equal(simulationLabel(false), LIVE_LABEL)
  assert.equal(simulationLabel(true, true), SIMULATION_LABEL)
})

test('a contract that cannot be displayed keeps its label', async (t) => {
  const page = dom()
  const create = page.document.createElement.bind(page.document)
  page.document.createElement = ((tag: string) => {
    if (tag === 'input') throw new RangeError('no room')
    return create(tag)
  }) as typeof page.document.createElement
  const handle = mountReplay(page.host, records())
  t.after(async () => { handle.destroy(); await page.close() })
  assert.ok(one(page.host, '[data-problem="render-failed"]'))
  assert.equal(one(page.host, '.argr-sim').textContent, CONTRACT_LABEL)
})

test('a second release is a problem and is not shown', () => {
  const { report, replay } = records()
  report.releases.base = { release: 'other', digest: 'cd'.repeat(32) }
  const model = buildModel(report, replay)
  assert.deepEqual(model.problems.map((p) => p.code), ['version'])
  assert.deepEqual(model.releases.map((r) => r.side), ['Contract'])
})

test('a pair and an unknown version are read as two releases', () => {
  const { report, replay } = example()
  const model = buildModel(report, replay)
  assert.equal(model.contract, false)
  assert.deepEqual(model.releases.map((r) => r.side), ['Base', 'Head'])
  assert.match(debriefText(model), / in release /)
  const other = buildModel({ ...report, version: 3 }, replay)
  assert.deepEqual(other.problems.map((p) => p.code), ['version'])
  assert.deepEqual(other.releases.map((r) => r.side), ['Base', 'Head'])
})
