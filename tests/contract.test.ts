/** A report of version 2 is about one contract. The replay shows one entry and never speaks of two releases. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOTH_LABEL, buildModel, CONTRACT_LABEL, debriefText, LIVE_LABEL, mountReplay, SIMULATION_LABEL, simulationLabel, TRIAL_LABEL, TRIAL_LINE } from '../src/index.ts'
import * as core from '../../core/src/index.ts'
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
  assert.equal(CONTRACT_LABEL, 'Checks of what is published for one contract address.')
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

/** FULL SPECTRUM: two versions, and a contract beside them. Made up. */
const both = () => {
  const { report, replay } = records()
  const [base, head] = [{ release: 'v1.0.0', digest: 'ab'.repeat(32) }, { release: 'v1.1.0', digest: 'cd'.repeat(32) }]
  Object.assign(report, { version: 1, service: 'FULL SPECTRUM', releases: { base, head } })
  report.evidence = [
    { id: 'ev-1', path: 'contract/chain/read.json', release: 'v1.1.0', pointer: '', excerpt: '{}' },
    { id: 'ev-2', path: 'contract/chain/written.json', release: 'v1.1.0', pointer: '/functions', excerpt: 'mint' },
    { id: 'ev-3', path: 'interface.json', release: 'v1.1.0', pointer: '/0', excerpt: 'mint' },
  ]
  report.findings[0].evidence = ['ev-1', 'ev-2', 'ev-3']
  report.assessments.push({ id: 'mirror.published', agent: 'MIRROR', check: 'Compare', status: 'assessed', reason: 'Contract 0xA11cE00000000000000000000000000000000077 on Robinhood Chain, read at 2026-12-30T10:20:30Z. More.' })
  report.agents.push({ callsign: 'MIRROR', version: '1.2.0', scope: 'Both.', status: 'completed' })
  replay.events.push({ second: 3, agent: 'MIRROR', findings: [], label: 'Compared', assessments: ['mirror.published'] })
  return { report, replay }
}
const NAME = 'Contract 0xA11c\u20260077, read at 2026-12-30T10:20:30Z'

test('beside two versions, what was read of a contract names the contract and not the newer version', async (t) => {
  const model = buildModel(both().report, both().replay)
  assert.deepEqual(model.problems, [])
  const text = debriefText(model)
  assert.ok(text.includes(`${NAME}, whole value`) && text.includes(`${NAME}, chain/written.json, at /functions`) && text.includes('interface.json in release v1.1.0, at /0'))
  assert.doesNotMatch(text, /contract\/chain|(?:read|written)\.json in release/)
  assert.ok(text.includes(BOTH_LABEL) && !text.includes(LIVE_LABEL))

  const page = dom()
  const handle = mountReplay(page.host, both())
  assert.equal(one(page.host, '.argr-sim').textContent, BOTH_LABEL)
  t.after(async () => { handle.destroy(); await page.close() })
  one(page.host, '.argr-finding').click()
  const rows = all(page.host, '.argr-evidence').map((item) => item.textContent)
  assert.ok(rows[0]!.startsWith(`Read from${NAME}`) && rows[1]!.startsWith(`Filechain/written.jsonRead from${NAME}`) && rows[2]!.startsWith('Fileinterface.jsonReleasev1.1.0'), rows.join('\n'))

  // Any other service, or a report without that sentence, is shown as it is.
  const other = both()
  other.report.service = 'RECON'
  assert.ok(debriefText(buildModel(other.report, other.replay)).includes(LIVE_LABEL))
  assert.match(debriefText(buildModel(other.report, other.replay)), /contract\/chain\/read\.json in release v1\.1\.0/)
})

test('PROVING GROUND on one contract: what was tried on a copy, with both facts about it', async (t) => {
  assert.equal(TRIAL_LABEL, core.TRIAL_NOTICE)
  assert.equal(TRIAL_LINE, core.TRIAL_LINE)
  for (const [open, reason, id = 'open'] of [[1, `A fresh copy was made. ${core.triesSentence(1234)}`, 'stop'], [1, core.triesSentence(1), 'fee'], [1, 'A fresh copy was made.', 'take'], [1, core.triesSentence(0), 'create'], [0, `A fresh copy was made. ${core.triesSentence(1234)}`], [1, `A fresh copy was made. ${core.triesSentence(1)}`], [1, 'A fresh copy was made.'], [0, core.triesSentence(0)]] as [number, string, string?][]) {
    const { report, replay } = records()
    Object.assign(report, { service: 'PROVING GROUND', findings: [], evidence: [], assessments: [
      { id: 'nexus.tried-copy', agent: 'NEXUS', check: 'Compare the code of the copy', status: 'assessed', reason },
      { id: `sentinel.tried-${id}`, agent: 'SENTINEL', check: 'Open it', status: open ? 'not_assessed' : 'assessed', reason: 'Made up.' },
    ] })
    report.agents.push({ callsign: 'NEXUS', version: '1.3.0', scope: 'One contract.', status: 'completed' })
    replay.events = [{ second: 0, agent: 'NEXUS', findings: [], label: 'Copied', assessments: ['nexus.tried-copy'] }]
    const model = buildModel(report, replay)
    assert.deepEqual([model.problems, model.contract, model.tried], [[], true, true])
    assert.equal(model.noFindings, core.nothingFound(report))
    assert.equal(model.noFindings.startsWith('Nothing was found'), id === 'open')
    const text = debriefText(model)
    for (const part of [TRIAL_LABEL, TRIAL_LINE, model.noFindings]) assert.ok(text.includes(part), part)
    const page = dom()
    const handle = mountReplay(page.host, { report, replay })
    t.after(async () => { handle.destroy(); await page.close() })
    assert.equal(one(page.host, '.argr-sim').textContent, TRIAL_LABEL)
    for (const part of [TRIAL_LINE, model.noFindings]) assert.ok(page.host.textContent!.includes(part), part)
    assert.doesNotMatch(page.host.textContent!, /No findings were recorded|what is published for one contract/)
  }
  assert.equal(buildModel(records().report, records().replay).tried, false)
  // The older form of the service compares two releases.
  const { report, replay } = both()
  assert.equal(buildModel({ ...report, service: 'PROVING GROUND' }, replay).tried, false)
})

test('the replay of a trial rests on its highest finding, and every stop has a true sentence', async (t) => {
  const { report, replay } = records(), scenario = (id: string, open = false) => ({ id: `sentinel.tried-${id}`, agent: 'SENTINEL', check: `Try ${id}`, status: open ? 'not_assessed' : 'assessed', reason: 'Made up reason.' })
  Object.assign(report, { service: 'PROVING GROUND', coverage: 'partial', assessments: [
    { id: 'nexus.tried-copy', agent: 'NEXUS', check: 'Compare the code of the copy', status: 'assessed', reason: `A fresh copy was made. ${core.triesSentence(550)}` },
    { id: 'sentinel.source', agent: 'SENTINEL', check: 'Read the published source', status: 'not_assessed', reason: 'It could not be read.' }, scenario('open'), scenario('sell'), scenario('buy', true),
  ] })
  report.agents.push({ callsign: 'NEXUS', version: '1.3.0', scope: 'One contract.', status: 'completed' })
  report.evidence = [{ id: 'ev-1', path: 'chain/tried.json', release: RELEASE, pointer: '/scenarios/6', excerpt: 'owner(): setGuard(true) -> done; buyer: sell 100 -> refused' }]
  replay.events = [
    { second: 0, agent: 'NEXUS', findings: [], label: 'Compares the copy with the published code', assessments: ['nexus.tried-copy'] },
    { second: 6, agent: 'SENTINEL', findings: ['f-1'], label: 'Reads what happened to a buyer on the copy', assessments: ['sentinel.source', 'sentinel.tried-open', 'sentinel.tried-sell', 'sentinel.tried-buy'] },
  ]
  const model = buildModel(report, replay)
  assert.deepEqual([model.problems, model.restAt, model.events.map(({ says }) => says)], [[], 6, ['How the copy was made.', null]])
  // Scenarios only. What else could not be read stands under the open questions, and no reason stands there twice.
  assert.deepEqual([model.counts.notAssessed, model.notAssessed.map(({ id }) => id), model.coverageNote], [1, ['sentinel.tried-buy'], core.howManyTried(report)])
  assert.deepEqual(model.openQuestions.map(({ text }) => text), [report.findings[0].recommendation, 'Not assessed: Read the published source. It could not be read.'])
  const text = debriefText(model)
  assert.match(text, /NEXUS \(OWL-05\)\. Compares the copy with the published code\. How the copy was made\./)
  assert.match(text, /owner\(\): setGuard\(true\), done; buyer: sell 100, refused/)
  assert.doesNotMatch(text, /No finding\.|->/)
  assert.equal(text.split('Made up reason.').length, 2)
  const page = dom(), handle = mountReplay(page.host, { report, replay })
  t.after(async () => { handle.destroy(); await page.close() })
  assert.equal(one<HTMLInputElement>(page.host, 'input[type=range]').value, '6')
  assert.match(one(page.host, '.argr-current').textContent!, /what happened to a buyer/)
  assert.ok(!page.host.textContent!.includes('0 findings, '))

  // Without a finding it opens with the whole mission, as every other replay does.
  Object.assign(report, { findings: [], evidence: [] })
  replay.events[1].findings = []
  const quiet = buildModel(report, replay)
  assert.deepEqual([quiet.restAt, quiet.events[1]!.says], [null, core.nothingFound(report)])
  handle.update({ report, replay })
  assert.equal(one<HTMLInputElement>(page.host, 'input[type=range]').value, String(quiet.duration))
  // Other services have no sentence of their own, and no other place to open.
  assert.deepEqual(buildModel(records().report, records().replay).events.map(({ says }) => says), [null])
})
