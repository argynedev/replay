import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildModel, debriefText } from '../src/index.ts'
import { SQUADRON } from '../src/squadron.ts'
import { example, FOLDERS } from './helpers.ts'

const codes = (report: unknown, replay: unknown) => buildModel(report, replay).problems.map((p) => p.code)

test('the examples have no problems and counts that match the report', () => {
  for (const folder of FOLDERS) {
    const { report, replay } = example(folder)
    const model = buildModel(report, replay)
    assert.deepEqual(model.problems, [], folder)
    assert.equal(model.counts.findings, report.findings.length)
    assert.equal(model.counts.evidence, report.evidence.length)
    assert.equal(model.counts.events, replay.events.length)
    assert.equal(model.owls.reduce((sum, owl) => sum + owl.findings.length, 0), report.findings.length)
    for (const finding of report.findings) {
      const view = model.findings.find((f) => f.id === finding.id)!
      assert.equal(view.agent, finding.agent)
      assert.deepEqual(view.evidence.map((e) => e.id), finding.evidence)
      assert.ok(view.inReplay)
    }
  }
})

test('the incomplete example keeps what was not assessed visible', () => {
  const model = buildModel(example().report, example().replay)
  assert.equal(model.coverage, 'partial')
  assert.equal(model.counts.notAssessed, 2)
  assert.deepEqual(model.notAssessed.map((a) => a.id), ['check-notes', 'check-deployment'])
  assert.equal(model.openQuestions.length, 5 + 2)
  const sentinel = model.events.find((e) => e.agent === 'SENTINEL')!
  assert.equal(sentinel.findings.length, 2, 'several findings on one event')
  assert.ok(model.findings.some((f) => f.evidence.length === 4), 'several evidence records on one finding')
})

test('the seed says that coverage is partial without a list, and counts nothing as zero', () => {
  const model = buildModel(example('seed').report, example('seed').replay)
  assert.equal(model.counts.notAssessed, null)
  assert.match(model.coverageNote, /does not list/)
})

test('each OWL has its own number and they share one blip', () => {
  assert.equal(new Set(SQUADRON.map((o) => o.shape)).size, 1)
  assert.deepEqual(SQUADRON.map((o) => o.number), ['OWL-01', 'OWL-02', 'OWL-03', 'OWL-04', 'OWL-05', 'OWL-06'])
})

test('a finding missing from the replay is still shown', () => {
  const { report, replay } = example()
  replay.events.splice(1, 1)
  const model = buildModel(report, replay)
  assert.equal(model.findings.length, 5)
  assert.deepEqual(model.missingFromReplay.map((f) => f.id), ['finding-new-operator-role', 'finding-new-preview'])
  assert.ok(codes(report, replay).includes('not-in-replay'))
  assert.match(debriefText(model), /Not in the replay timeline/)
})

test('unknown ids are reported and do not become findings', () => {
  const { report, replay } = example()
  replay.events[0].findings.push('nope')
  replay.events[0].assessments.push('no-check')
  const model = buildModel(report, replay)
  assert.deepEqual(model.events[0]!.unknownFindings, ['nope'])
  assert.deepEqual(model.events[0]!.unknownAssessments, ['no-check'])
  assert.deepEqual(codes(report, replay), ['unknown-finding', 'unknown-assessment'])
  assert.equal(model.findings.length, 5)
})

test('duplicate and out-of-order events are reported, sorted and shown once', () => {
  const { report, replay } = example()
  replay.events.reverse()
  replay.events.push(structuredClone(replay.events[0]))
  const model = buildModel(report, replay)
  assert.equal(model.events.length, 6)
  assert.deepEqual(model.events.map((e) => e.second), [0, 6, 12, 18, 24, 30])
  const found = codes(report, replay)
  assert.ok(found.includes('out-of-order') && found.includes('duplicate-event'))
})

test('a finding shown by two events is listed once in the timeline', () => {
  const { report, replay } = example()
  replay.events[4].findings.push('finding-changed-files')
  const model = buildModel(report, replay)
  assert.equal(model.events.flatMap((e) => e.findings).length, 5)
  assert.ok(codes(report, replay).includes('repeated-finding'))
  assert.ok(codes(report, replay).includes('duplicate-event') === false)
})

test('duplicate finding ids keep both findings', () => {
  const { report, replay } = example()
  report.findings.push({ ...report.findings[0], title: 'Second with the same id' })
  const model = buildModel(report, replay)
  assert.equal(model.findings.length, 6)
  assert.equal(new Set(model.findings.map((f) => f.key)).size, 6)
  assert.ok(model.findings.every((f) => f.inReplay))
  assert.ok(codes(report, replay).includes('duplicate-finding'))
})

test('missing fields are named, and the findings stay', () => {
  const { report, replay } = example()
  delete report.findings[0].title
  delete report.findings[1].agent
  delete report.findings[2].evidence
  delete report.findings[3].id
  report.findings.push(null)
  delete replay.events[2].second
  const model = buildModel(report, replay)
  assert.equal(model.counts.findings, 6)
  assert.equal(model.findings.length, 6)
  assert.equal(model.events.at(-1)!.second, null)
  const found = codes(report, replay)
  for (const code of ['missing-field', 'no-evidence', 'bad-entry', 'bad-time', 'not-in-replay', 'agent-mismatch']) assert.ok(found.includes(code), code)
  assert.doesNotThrow(() => debriefText(model))
})

test('coverage is never shown as better than the records support', () => {
  const { report, replay } = example()
  report.coverage = 'complete'
  const model = buildModel(report, replay)
  assert.equal(model.coverage, 'partial')
  assert.ok(codes(report, replay).includes('coverage'))
  delete report.coverage
  assert.equal(buildModel(report, replay).coverage, 'unknown')
})

test('a missing list is unknown, not zero', () => {
  const { report, replay } = example()
  delete report.findings
  const model = buildModel(report, replay)
  assert.equal(model.counts.findings, null)
  assert.equal(model.empty, false)
  assert.ok(codes(report, replay).includes('missing-field'))
})

test('an empty mission is recognised without problems', () => {
  const report = { version: 1, missionId: 'm', service: 'RECON', simulation: true, coverage: 'complete', evidence: [], findings: [] }
  const model = buildModel(report, { missionId: 'm', events: [] })
  assert.equal(model.empty, true)
  assert.deepEqual(model.problems, [])
  assert.equal(model.duration, 0)
})

test('a replay for another mission is not used', () => {
  const { report, replay } = example()
  replay.missionId = 'someone-else'
  const model = buildModel(report, replay)
  assert.equal(model.events.length, 0)
  assert.equal(model.counts.events, null)
  assert.equal(model.findings.length, 5)
  assert.deepEqual(codes(report, replay), ['mission-mismatch'])
})

test('hidden and direction-changing characters are made visible', () => {
  const { report, replay } = example()
  report.findings[0].title = 'safe\u202Eelif\u200B'
  assert.equal(buildModel(report, replay).findings[0]!.title, 'safe[U+202E]elif[U+200B]')
})

test('no input makes it throw', () => {
  const junk: unknown[] = [undefined, null, 0, 'x', true, [], [1], {}, { findings: 7 }, { events: 'no' }]
  for (const a of junk) for (const b of junk) assert.doesNotThrow(() => debriefText(buildModel(a, b)))
  const base = example()
  const fields = [['report', 'findings'], ['report', 'evidence'], ['report', 'assessments'], ['report', 'agents'], ['report', 'releases'],
    ['report', 'scenarios'], ['report', 'missionId'], ['replay', 'events'], ['replay', 'missionId']] as const
  for (const [record, field] of fields) for (const value of junk) {
    const copy = structuredClone(base)
    copy[record][field] = value
    assert.doesNotThrow(() => debriefText(buildModel(copy.report, copy.replay)), `${record}.${field}`)
    assert.notEqual(buildModel(copy.report, copy.replay).problems.some((p) => p.code === 'unreadable'), true, `${record}.${field}`)
  }
  const hostile = { get findings(): never { throw new Error('boom') } }
  assert.equal(buildModel(hostile, {}).readable, false)
})

test('scenarios show expected and observed outcomes', () => {
  const { report, replay } = example()
  report.scenarios = [{ role: 'reader', action: 'approve', expected: false, observed: true }]
  assert.match(debriefText(buildModel(report, replay)), /reader, approve: expected refused, observed allowed\. MISMATCH\./)
})
