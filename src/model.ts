/**
 * Turns a report and a replay into everything the page shows. Nothing is added that the records
 * do not hold. The input is untrusted: every problem is listed, and a finding that is in the
 * report is always in the result.
 */
import { SQUADRON } from './squadron.ts'
import { plural, short, shortPath, visible } from './text.ts'
import type {
  AssessmentView, EventView, EvidenceView, FindingView, OwlView, Problem, ReplayModel, ScenarioView,
} from './types.ts'

type Json = Record<string, unknown>

/** Time added after the last event, so it can be read before playback ends. */
const TAIL = 6

const PROBLEM_LIMIT = 100

const isObject = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value)
const own = (record: Json, key: string): unknown => (Object.hasOwn(record, key) ? record[key] : undefined)
const raw = (record: Json, key: string): string | null => {
  const value = own(record, key)
  return typeof value === 'string' && /\S/.test(value) ? value : null
}
const text = (record: Json, key: string): string | null => {
  const value = raw(record, key)
  return value === null ? null : visible(value)
}
/** For values that are repeated wherever they are used. */
const name = (record: Json, key: string, cut: (value: string) => string = short): string | null => {
  const value = raw(record, key)
  return value === null ? null : cut(value)
}
/** Like text, but an empty string is a value. */
const anyText = (record: Json, key: string): string | null => {
  const value = own(record, key)
  return typeof value === 'string' ? visible(value) : null
}

const NO_FINDINGS = 'No findings were recorded. That only covers the checks listed in this report.'

/** A model with nothing to show but its problems. */
export function unreadableModel(problems: Problem[], simulation = true, contract = false, beside = false, tried = false): ReplayModel {
  return {
    simulation, contract, beside, tried, noFindings: NO_FINDINGS, readable: false, empty: false, missionId: null, service: null,
    coverage: 'unknown', coverageNote: 'No report could be read, so coverage is unknown.',
    problemsNotListed: 0,
    releases: [], findings: [], owls: [], events: [], notAssessed: [], missingFromReplay: [], openQuestions: [],
    scenarios: [], scenariosCompared: false, counts: { findings: null, evidence: null, notAssessed: null, events: null }, restAt: null, duration: 0, problems,
  }
}

/** False only for a report that says `simulation: false` itself. */
function simulationOf(report: unknown): boolean {
  try {
    return !(isObject(report) && own(report, 'simulation') === false)
  } catch {
    return true
  }
}

/** Where FULL SPECTRUM keeps what it reads of a contract, in the newer of the two versions. */
const CONTRACT_FOLDER = 'contract/'
/**
 * The name of that contract, or null. MIRROR writes the address and the time into the first sentence of this check. The
 * same as contract-part.ts in core, which a page that shows only a replay does not load.
 */
function contractBeside(report: Json): string | null {
  if (own(report, 'service') !== 'FULL SPECTRUM') return null
  const checks = own(report, 'assessments')
  const check = Array.isArray(checks) ? checks.find((entry) => isObject(entry) && own(entry, 'id') === 'mirror.published' && own(entry, 'agent') === 'MIRROR') as Json | undefined : undefined
  const reason = check && own(check, 'reason')
  const [, address, readAt] = (typeof reason === 'string' && /^Contract (0x[0-9a-fA-F]{40}) on [^\n]{1,80}?, read at (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z)\./.exec(reason)) || []
  return address === undefined ? null : `Contract ${address.slice(0, 6)}\u2026${address.slice(-4)}, read at ${readAt}`
}

/** Version 2 is about one contract. */
function contractOf(report: unknown): boolean {
  try {
    return isObject(report) && own(report, 'version') === 2
  } catch {
    return false
  }
}

/** PROVING GROUND on one contract tried a copy of it. */
function triedOf(report: unknown): boolean {
  try {
    return contractOf(report) && own(report as Json, 'service') === 'PROVING GROUND'
  } catch {
    return false
  }
}
/** The checks of a trial that are scenarios. The reading of the published source is none. */
const isScenario = ({ id }: AssessmentView): boolean => id !== null && /^(?:sentinel|nexus)\.tried-[a-z-]+$/.test(id)
/** The same as howManyTried in trial-part.ts in core. */
function howManyTried(assessments: AssessmentView[]): string {
  const scenarios = assessments.filter(isScenario), open = scenarios.filter(({ status }) => status !== 'assessed').length
  return open ? `${open} of ${scenarios.length} scenarios ${open === 1 ? 'was' : 'were'} not tried.` : `All ${scenarios.length} scenarios were tried on the copy.`
}
const IMPACTS = ['info', 'low', 'medium', 'high']
/** The same as nothingFound in trial-part.ts in core, which a page that shows only a replay does not load. */
function nothingFound(assessments: AssessmentView[]): string {
  const reason = assessments.find(({ id, agent }) => id === 'nexus.tried-copy' && agent === 'NEXUS')?.reason
  const [, tries] = /(?:^|\. )(\d{1,3}(?:,\d{3})*) (?:tries were|try was) made on the copy\.$/.exec(reason ?? '') ?? []
  const scenarios = assessments.filter(isScenario), open = scenarios.filter(({ status }) => status !== 'assessed')
  if (open.some(({ id }) => /-(?:stop|fee|take|create)$/.test(id!))) return `${open.length} of ${scenarios.length} scenarios could not be tried on the copy, so this result is not complete. Nothing was found in ${!tries || tries === '0' ? 'what was tried' : tries === '1' ? 'the one try that was made' : `the ${tries} tries that were made`}.`
  return `Nothing was found ${tries && tries !== '0' ? `in ${tries} ${tries === '1' ? 'try' : 'tries'} ` : ''}on the copy.${
    open.length ? ` ${howManyTried(assessments)}` : ''}`
}

/** An agent in a sentence: with its number, if it is one of the squadron. */
function named(agent: string | null): string {
  const owl = SQUADRON.find((entry) => entry.callsign === agent)
  return owl ? `${owl.callsign} (${owl.number})` : short(agent ?? 'no agent')
}

export function buildModel(report: unknown, replay: unknown): ReplayModel {
  try {
    return build(report, replay)
  } catch {
    return unreadableModel([{ code: 'unreadable', level: 'error', message: 'The records could not be read.' }], simulationOf(report), contractOf(report), false, triedOf(report))
  }
}

function build(report: unknown, replay: unknown): ReplayModel {
  const problems: Problem[] = []
  let notListed = 0
  const kinds = new Set<string>()
  // Callers shorten any name they put in a message.
  const note = (level: Problem['level'], code: string, message: string) => {
    const problem: Problem = { code, level, message: visible(message) }
    if (problems.length < PROBLEM_LIMIT) problems.push(problem)
    else {
      notListed++
      if (kinds.has(code)) return
      // A new kind takes the place of one of the most repeated kind, so that no kind goes unmentioned.
      const counts = new Map<string, number>()
      for (const p of problems) counts.set(p.code, (counts.get(p.code) ?? 0) + 1)
      const [common] = [...counts].sort((a, b) => b[1] - a[1])[0]!
      problems.splice(problems.findLastIndex((p) => p.code === common), 1)
      problems.push(problem)
    }
    kinds.add(code)
  }
  const error = (code: string, message: string) => note('error', code, message)
  const warn = (code: string, message: string) => note('warning', code, message)

  if (!isObject(report)) {
    error('report-missing', 'There is no report record. Nothing can be shown without it.')
    return unreadableModel(problems, simulationOf(report))
  }

  /** The list at `key`, or null when the record does not hold one. */
  const list = (record: Json, key: string, what: string, required: boolean): unknown[] | null => {
    const value = own(record, key)
    if (Array.isArray(value)) return value
    if (value !== undefined) error('not-a-list', `${what} is not a list.`)
    else if (required) error('missing-field', `${what} is missing.`)
    return null
  }
  const objects = (entries: unknown[] | null, what: string): Json[] => (entries ?? []).flatMap((entry, i) => {
    if (isObject(entry)) return [entry]
    error('bad-entry', `${what} ${i + 1} is not a record.`)
    return []
  })

  // Anything but version 2 is read as a comparison of two releases.
  const [contract, tried] = [contractOf(report), triedOf(report)]
  if (!contract && own(report, 'version') !== 1) error('version', 'The report does not say it is version 1 or 2. It is read as version 1.')
  const simulation = simulationOf(report)
  if (simulation && own(report, 'simulation') !== true) warn('simulation', 'The report does not mark itself as simulated.')
  const missionId = name(report, 'missionId')
  if (missionId === null) error('missing-field', 'The report has no mission id.')
  const service = name(report, 'service')
  if (service === null) error('missing-field', 'The report names no service.')

  // Evidence
  const beside = contract ? null : contractBeside(report)
  const evidenceList = list(report, 'evidence', 'The evidence list', true)
  const evidenceById = new Map<string, EvidenceView>()
  for (const entry of objects(evidenceList, 'Evidence record')) {
    const id = raw(entry, 'id')
    if (id === null) { error('missing-field', 'An evidence record has no id.'); continue }
    if (evidenceById.has(id)) { error('duplicate-evidence', `Two evidence records have the id "${short(id)}". The first is shown.`); continue }
    const view: EvidenceView = {
      id: short(id), missing: false, path: name(entry, 'path', shortPath), fullPath: text(entry, 'path'),
      release: name(entry, 'release', shortPath), contract: null,
      pointer: typeof own(entry, 'pointer') === 'string' ? shortPath(own(entry, 'pointer') as string) : null,
      excerpt: anyText(entry, 'excerpt'),
    }
    // The steps of a trial, without the arrows between a call and what came of it.
    if (tried && view.excerpt !== null && raw(entry, 'path') === 'chain/tried.json') view.excerpt = view.excerpt.replaceAll(' -> ', ', ')
    if (view.path === null) error('missing-field', `Evidence "${short(id)}" names no file.`)
    if (view.release === null) error('missing-field', `Evidence "${short(id)}" names no release.`)
    const written = own(entry, 'path')
    if (beside !== null && typeof written === 'string' && written.startsWith(CONTRACT_FOLDER)) {
      const file = written.slice(CONTRACT_FOLDER.length)
      const isRead = file === 'chain/read.json'
      Object.assign(view, { contract: beside, path: isRead ? null : shortPath(file), fullPath: isRead ? null : visible(file) })
    }
    evidenceById.set(id, view)
  }

  // Findings. Every entry of the report's list gets a row, so the count always matches.
  const findingList = list(report, 'findings', 'The findings list', true)
  const findings: FindingView[] = []
  const findingsById = new Map<string, FindingView[]>()
  const usedEvidence = new Set<string>()
  ;(findingList ?? []).forEach((entry, i) => {
    const record = isObject(entry) ? entry : {}
    if (!isObject(entry)) error('bad-entry', `Finding ${i + 1} is not a record.`)
    const id = raw(record, 'id')
    const which = id === null ? `Finding ${i + 1}` : `Finding "${short(id)}"`
    if (id === null) error('missing-field', `Finding ${i + 1} has no id.`)
    const title = text(record, 'title')
    if (title === null) error('missing-field', `${which} has no title.`)
    const agent = raw(record, 'agent')
    if (agent === null) error('missing-field', `${which} names no agent.`)

    const refs = own(record, 'evidence')
    if (!Array.isArray(refs) || refs.length === 0) error('no-evidence', `${which} refers to no evidence.`)
    const listed: unknown[] = Array.isArray(refs) ? refs : []
    const distinct = [...new Set(listed)]
    if (distinct.length < listed.length) error('duplicate-reference', `${which} lists the same evidence more than once. It is shown once.`)
    const evidence: EvidenceView[] = distinct.map((ref) => {
      if (typeof ref === 'string') {
        const found = evidenceById.get(ref)
        if (found) { usedEvidence.add(ref); return found }
      }
      const label = typeof ref === 'string' ? ref : 'unreadable reference'
      error('dangling-evidence', `${which} refers to evidence "${short(label)}", which is not in the report.`)
      return { id: short(label), missing: true, path: null, fullPath: null, release: null, contract: null, pointer: null, excerpt: null }
    })

    const view: FindingView = {
      key: `f${i}`, id, agent, title: title ?? '(no title recorded)', detail: text(record, 'detail'),
      impact: text(record, 'impact'), confidence: text(record, 'confidence'),
      recommendation: text(record, 'recommendation'), evidence, second: null, inReplay: false,
    }
    findings.push(view)
    if (id !== null) {
      const same = findingsById.get(id)
      if (same) { error('duplicate-finding', `Two findings have the id "${short(id)}". Both are shown.`); same.push(view) }
      else findingsById.set(id, [view])
    }
  })
  const unused = [...evidenceById.keys()].filter((id) => !usedEvidence.has(id)).length
  if (unused > 0 && findingList !== null) warn('unused-evidence', `${plural(unused, 'evidence record is', 'evidence records are')} not used by any finding.`)

  // Assessments
  const assessmentList = list(report, 'assessments', 'The assessments list', false)
  const assessments: AssessmentView[] = objects(assessmentList, 'Assessment').map((entry, i) => {
    const id = raw(entry, 'id')
    const status = own(entry, 'status')
    const check = text(entry, 'check')
    if (check === null) error('missing-field', `Assessment ${i + 1} does not name its check.`)
    if (status !== 'assessed' && status !== 'not_assessed') error('bad-status', `Assessment ${i + 1} has no usable status.`)
    if (status === 'not_assessed' && text(entry, 'reason') === null) error('missing-field', `Assessment ${i + 1} was not assessed and gives no reason.`)
    return {
      key: `a${i}`, id, agent: raw(entry, 'agent'), check: check ?? '(check not recorded)',
      status: status === 'assessed' || status === 'not_assessed' ? status : 'unknown', reason: text(entry, 'reason'),
    }
  })
  const assessmentsById = new Map<string, AssessmentView>()
  for (const item of assessments) {
    if (item.id === null) error('missing-field', `The check "${short(item.check)}" has no id.`)
    else if (assessmentsById.has(item.id)) error('duplicate-assessment', `Two assessments have the id "${short(item.id)}".`)
    else assessmentsById.set(item.id, item)
  }

  // Replay
  const events: EventView[] = []
  let replayEvents: unknown[] | null = null
  if (!isObject(replay)) {
    error('replay-missing', 'There is no replay record, so there is no timeline. The findings below come from the report.')
  } else if (typeof own(replay, 'missionId') !== 'string' || own(replay, 'missionId') !== own(report, 'missionId')) {
    error('mission-mismatch', `The replay is for mission "${name(replay, 'missionId') ?? 'not recorded'}" and the report is for "${missionId ?? 'not recorded'}". The replay is not used.`)
  } else {
    replayEvents = list(replay, 'events', 'The list of replay events', true)
  }

  const seenEvents = new Set<string>()
  const shownFindings = new Set<string>()
  const shownAssessments = new Set<string>()
  let previous = -Infinity
  ;(replayEvents ?? []).forEach((entry, i) => {
    const which = `Replay event ${i + 1}`
    if (!isObject(entry)) { error('bad-entry', `${which} is not a record.`); return }
    const value = own(entry, 'second')
    const second = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
    if (second === null) error('bad-time', `${which} has no usable time. It is listed at the end.`)
    else {
      if (second < previous) warn('out-of-order', `${which} is earlier than an event before it. The timeline is sorted by time.`)
      previous = Math.max(previous, second)
    }
    const agent = raw(entry, 'agent')
    if (agent === null) error('missing-field', `${which} names no agent.`)
    const ids = (key: string, required: boolean): string[] => (list(entry, key, `The ${key} of ${which.toLowerCase()}`, required) ?? [])
      .flatMap((ref) => {
        if (typeof ref === 'string') return [ref]
        error('bad-entry', `${which} holds a reference that is not text.`)
        return []
      })
    const findingIds = ids('findings', true)
    const assessmentIds = ids('assessments', false)
    const label = text(entry, 'label')

    const signature = JSON.stringify([second, agent, label, findingIds, assessmentIds])
    if (seenEvents.has(signature)) { warn('duplicate-event', `${which} repeats an earlier event. It is shown once.`); return }
    seenEvents.add(signature)

    const event: EventView = {
      key: `e${i}`, second, agent, label, findings: [], unknownFindings: [], assessments: [], unknownAssessments: [], says: null,
    }
    for (const id of findingIds) {
      const matches = findingsById.get(id)
      if (!matches) {
        error('unknown-finding', `${which} refers to finding "${short(id)}", which is not in the report.`)
        event.unknownFindings.push(short(id))
        continue
      }
      if (shownFindings.has(id)) { warn('repeated-finding', `Finding "${short(id)}" appears in the replay more than once.`); continue }
      shownFindings.add(id)
      for (const finding of matches) {
        if (finding.agent !== agent) {
          warn('agent-mismatch', `${which} credits finding "${short(id)}" to ${named(agent)}, and the report credits ${named(finding.agent)}. The report is followed.`)
        }
        finding.inReplay = true
        finding.second = second
        event.findings.push(finding)
      }
    }
    for (const id of assessmentIds) {
      const found = assessmentsById.get(id)
      if (!found) {
        error('unknown-assessment', `${which} refers to check "${short(id)}", which is not in the report.`)
        event.unknownAssessments.push(short(id))
      } else if (shownAssessments.has(id)) {
        warn('repeated-assessment', `Check "${short(id)}" appears in the replay more than once.`)
      } else {
        shownAssessments.add(id)
        event.assessments.push(found)
      }
    }
    if (tried && event.findings.length + event.unknownFindings.length === 0) {
      event.says = event.assessments.some(({ id }) => id === 'nexus.tried-copy') ? 'How the copy was made.' : event.assessments.some(isScenario) ? nothingFound(assessments) : null
    }
    events.push(event)
  })
  events.sort((a, b) => (a.second ?? Infinity) - (b.second ?? Infinity) || 0)

  const missingFromReplay = findings.filter((finding) => !finding.inReplay)
  if (replayEvents !== null && missingFromReplay.length > 0) {
    error('not-in-replay', `${plural(missingFromReplay.length, 'finding')} in the report ${missingFromReplay.length === 1 ? 'is' : 'are'} not in the replay. ${missingFromReplay.length === 1 ? 'It is' : 'They are'} listed separately.`)
  }

  // Coverage is never shown as better than the report's own records support.
  const agentList = list(report, 'agents', 'The list of agent runs', false)
  const runs = objects(agentList, 'Agent run')
  const notAssessed = assessments.filter((a) => a.status === 'not_assessed')
  const unclear = assessments.filter((a) => a.status === 'unknown').length
  // What keeps the records from showing that every check was made. A list that is absent altogether
  // is different: it has its own note below.
  const gaps: string[] = []
  if (Object.hasOwn(report, 'assessments')) {
    if (assessmentList === null) gaps.push('the list of checks cannot be read')
    else if (assessmentList.length === 0) gaps.push('the list of checks is empty')
    else if (assessments.length < assessmentList.length) gaps.push('a check cannot be read')
  }
  if (Object.hasOwn(report, 'agents')) {
    if (agentList === null) gaps.push('the list of agent runs cannot be read')
    else if (runs.length < agentList.length) gaps.push('an agent run cannot be read')
    if (runs.some((run) => own(run, 'status') !== 'completed')) gaps.push('an agent run is not recorded as completed')
  }
  const stated = own(report, 'coverage')
  let coverage: ReplayModel['coverage'] = stated === 'complete' || stated === 'partial' ? stated : 'unknown'
  let coverageNote: string
  if (coverage === 'unknown') error('coverage', 'The report does not state its coverage.')
  if (notAssessed.length > 0) gaps.push('a check was not assessed')
  if (unclear > 0) gaps.push('a check has no usable status')
  if (coverage === 'complete' && gaps.length > 0) {
    error('coverage', `The report says coverage is complete, but ${gaps.join(', and ')}. Coverage is shown as partial.`)
    coverage = 'partial'
  }
  const scenariosOpen = notAssessed.filter(isScenario), others = notAssessed.filter((one) => !isScenario(one))
  if (tried && (notAssessed.length > 0 || coverage !== 'unknown')) {
    coverageNote = assessments.some(isScenario) && unclear === 0 && (scenariosOpen.length > 0 || others.length > 0 || coverage === 'complete') ? howManyTried(assessments) : 'Not everything was tried on the copy.'
  } else if (notAssessed.length > 0) {
    coverageNote = `${plural(notAssessed.length, 'check was', 'checks were')} not assessed. That is neither a pass nor a finding.`
  } else if (coverage === 'partial') {
    coverageNote = !Object.hasOwn(report, 'assessments')
      ? 'Coverage is partial, but this report does not list which checks were not assessed.'
      : gaps.length > 0
        ? `Coverage is partial: ${gaps.join(', and ')}.`
        : 'Coverage is partial. See the agent runs for what was not finished.'
  } else if (coverage === 'complete') {
    coverageNote = assessmentList === null
      ? 'This report does not list its individual checks. Anything not examined is unknown.'
      : 'Every check listed in this report was assessed. Anything not listed was not examined.'
  } else {
    coverageNote = 'Treat the result as incomplete.'
  }

  // OWLs named anywhere in the records, squadron order first.
  const names = new Set<string | null>([
    ...runs.map((run) => raw(run, 'callsign')).filter((name) => name !== null),
    ...findings.map((f) => f.agent), ...assessments.map((a) => a.agent), ...events.map((e) => e.agent),
  ])
  const order = (agent: string | null) => {
    const at = SQUADRON.findIndex((owl) => owl.callsign === agent)
    return at < 0 ? SQUADRON.length : at
  }
  const owls: OwlView[] = [...names].sort((a, b) => order(a) - order(b)).map((agent) => {
    const known = SQUADRON.find((owl) => owl.callsign === agent)
    if (!known && agent !== null) warn('unknown-agent', `"${short(agent)}" is not one of the six OWLs.`)
    const run = runs.find((entry) => raw(entry, 'callsign') === agent) ?? {}
    return {
      agent, name: agent === null ? 'No agent recorded' : short(agent), number: known?.number ?? null,
      shape: known?.shape ?? 'star', version: name(run, 'version'), scope: text(run, 'scope'), status: name(run, 'status'),
      findings: findings.filter((f) => f.agent === agent), assessments: assessments.filter((a) => a.agent === agent),
    }
  })

  // Releases and scenarios
  const releaseRecord = own(report, 'releases')
  if (contract && isObject(releaseRecord) && Object.hasOwn(releaseRecord, 'base')) error('version', 'The report is about one contract, but it names a second release. Only the contract is shown.')
  const releases: ReplayModel['releases'] = !isObject(releaseRecord) ? [] : (contract ? ['head'] as const : ['base', 'head'] as const).map((key) => {
    const side = own(releaseRecord, key)
    const record = isObject(side) ? side : {}
    return { side: contract ? 'Contract' : key === 'base' ? 'Base' : 'Head', release: name(record, 'release', shortPath), digest: name(record, 'digest') }
  })
  const flag = (record: Json, key: string) => {
    const value = own(record, key)
    return typeof value === 'boolean' ? value : null
  }
  const scenarios: ScenarioView[] = objects(list(report, 'scenarios', 'The scenarios list', false), 'Scenario').map((entry) => ({
    role: text(entry, 'role') ?? '(role not recorded)', action: text(entry, 'action') ?? '(action not recorded)',
    expected: flag(entry, 'expected'), observed: flag(entry, 'observed'),
  }))

  // The records have no question field. What is left open is each recommended action and each unmade check.
  const openQuestions: ReplayModel['openQuestions'] = [
    ...findings.filter((f) => f.recommendation !== null)
      .map((f) => ({ agent: f.agent, text: f.recommendation!, findingKey: f.key })),
    ...(tried ? others : notAssessed).map((a) => ({
      agent: a.agent, text: `Not assessed: ${a.check}. ${a.reason ?? 'No reason recorded.'}`, findingKey: null,
    })),
  ]

  const highest = findings.filter(({ second }) => second !== null)
    .reduce<FindingView | null>((best, one) => (best && IMPACTS.indexOf(best.impact ?? '') >= IMPACTS.indexOf(one.impact ?? '') ? best : one), null)
  const last = events.reduce((max, event) => Math.max(max, event.second ?? 0), 0)
  return {
    simulation,
    contract,
    beside: beside !== null,
    tried, noFindings: tried ? nothingFound(assessments) : NO_FINDINGS,
    readable: true,
    empty: findingList !== null && findings.length === 0 && events.length === 0,
    missionId, service, coverage, coverageNote, releases, findings, owls, events, notAssessed: tried ? scenariosOpen : notAssessed, missingFromReplay,
    openQuestions, scenarios,
    scenariosCompared: !assessments.some((a) => a.id === 'mission.scenarios' && a.status !== 'assessed'),
    counts: {
      findings: findingList === null ? null : findings.length,
      evidence: evidenceList === null ? null : evidenceList.length,
      notAssessed: assessmentList === null ? null : (tried ? scenariosOpen : notAssessed).length,
      events: replayEvents === null ? null : events.length,
    },
    restAt: highest?.second ?? null,
    // Whole seconds, so that the slider, which moves in steps of one, can reach the end.
    duration: events.some((event) => event.second !== null) ? Math.ceil(last + TAIL) : 0,
    problems,
    problemsNotListed: notListed,
  }
}
