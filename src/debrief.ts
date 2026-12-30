/** The whole mission as plain text, from the same model as the page. */
import { clock, plural } from './text.ts'
import type { EvidenceView, FindingView, ReplayModel } from './types.ts'

export interface DebriefSection {
  heading: string
  lines: string[]
}

export const SIMULATION_LABEL = 'SIMULATION: local simulated result.'
/** For a report of real files, which says so with `simulation: false`. */
export const LIVE_LABEL = 'Fixed rule checks of the files that were supplied.'

/** The same for a report about one contract, where nobody supplied files. */
export const CONTRACT_LABEL = 'Checks of what is published for one contract address.'

/** The same for two versions with the contract made from them. */
export const BOTH_LABEL = 'Checks of two versions and of what is published for one contract address.'

/** The same for a copy of one contract that was tried. This and the line for it are the same as in trial-part.ts in core. */
export const TRIAL_LABEL = 'Fixed scenarios tried on a fresh copy of one contract.'
export const TRIAL_LINE = 'The copy starts as on the first day and has no real exchange. A contract can also notice that it is a copy and behave differently.'

/** The label a report is shown under. Only exactly `false` is a real result. `contract` is true for a report of version 2, `beside` for one of two versions with a contract, `tried` for a copy that was tried. */
export const simulationLabel = (simulation: unknown, contract = false, beside = false, tried = false): string =>
  (simulation !== false ? SIMULATION_LABEL : tried ? TRIAL_LABEL : contract ? CONTRACT_LABEL : beside ? BOTH_LABEL : LIVE_LABEL)

/** The name of an entry of `releases`. */
export const releaseLabel = (side: ReplayModel['releases'][number]['side']): string => (side === 'Contract' ? side : `${side} release`)

export const NOT_STATED = 'Not stated in the report'

export function evidenceLine(item: FindingView['evidence'][number], contract = false): string {
  if (item.missing) return `${item.id}: referenced, but not in the report`
  const where = item.pointer === null ? '' : item.pointer === '' ? ', whole value' : `, at ${item.pointer}`
  const excerpt = item.excerpt === null ? '' : item.excerpt === '' ? '. Excerpt: empty' : `. Excerpt: ${item.excerpt}`
  if (item.contract !== null) return `${item.contract}${item.path === null ? '' : `, ${item.path}`}${where}${excerpt}`
  const release = item.release ?? 'not recorded'
  return `${item.path ?? 'file not recorded'}${contract ? `, read from ${release}` : ` in release ${release}`}${where}${excerpt}`
}

/** Where nothing was left out. */
export const nothingOpen = ({ counts, tried }: ReplayModel): string =>
  (counts.notAssessed === null ? 'The report does not list its checks.' : tried ? 'No scenario was left out.' : 'No listed check is marked as not assessed.')

/** A record longer than this is written out once and named after that. */
const REPEATABLE = 200

export function problemsNotListed(n: number): string {
  return `${plural(n, 'more problem is', 'more problems are')} not listed.`
}

export function count(value: number | null): string {
  return value === null ? 'Not listed' : String(value)
}

export function debrief(model: ReplayModel): DebriefSection[] {
  const sections: DebriefSection[] = []
  const add = (heading: string, lines: string[]) => { sections.push({ heading, lines }) }
  const owlName = (agent: string | null) => {
    const owl = model.owls.find((entry) => entry.agent === agent)
    return !owl ? 'No agent recorded' : owl.number ? `${owl.name} (${owl.number})` : owl.name
  }

  if (model.problems.length > 0) {
    const rest = model.problemsNotListed > 0 ? [problemsNotListed(model.problemsNotListed)] : []
    add('Problems in these records', [...model.problems.map((p) => p.message), ...rest])
  }
  if (!model.readable) return sections

  add('Mission', [
    simulationLabel(model.simulation, model.contract, model.beside, model.tried),
    ...(model.tried ? [TRIAL_LINE, ...(model.counts.findings === 0 ? [model.noFindings] : [])] : []),
    `Mission ${model.missionId ?? 'not recorded'}, service ${model.service ?? 'not recorded'}.`,
    `Findings: ${count(model.counts.findings)}. ${model.tried ? 'Not tried' : 'Not assessed'}: ${count(model.counts.notAssessed)}. Evidence records: ${count(model.counts.evidence)}.`,
    ...model.releases.map((r) => `${releaseLabel(r.side)} ${r.release ?? 'not recorded'}, SHA-256 ${r.digest ?? 'not recorded'}.`),
  ])
  add(model.tried ? 'What was tried' : 'Coverage', [`${model.tried ? '' : `Coverage: ${model.coverage}. `}${model.coverageNote}`])

  add('Timeline', model.events.length === 0 ? ['No replay events.'] : model.events.map((event) => {
    const parts = [
      ...event.findings.map((f) => f.title),
      ...event.unknownFindings.map((id) => `unknown finding ${id}`),
    ]
    const label = event.label ? `${event.label}. ` : ''
    const found = parts.length === 0 ? event.says ?? 'No finding.' : `${plural(parts.length, 'finding')}: ${parts.join('; ')}.`
    return `${clock(event.second)} ${owlName(event.agent)}. ${label}${found}`
  }))

  const written = new Set<EvidenceView>()
  const cite = (item: EvidenceView) => {
    const line = evidenceLine(item, model.contract)
    if (line.length <= REPEATABLE) return line
    if (written.has(item)) return `${item.id}, written out above`
    written.add(item)
    return line
  }

  for (const owl of model.owls) {
    const lines: string[] = []
    if (owl.scope) lines.push(`Scope: ${owl.scope}${owl.version ? ` (version ${owl.version})` : ''}. Run ${owl.status ?? 'status not recorded'}.`)
    if (owl.findings.length === 0) lines.push('No findings recorded.')
    for (const f of owl.findings) {
      lines.push(`${f.title}. Impact: ${f.impact ?? NOT_STATED}. Confidence: ${f.confidence ?? NOT_STATED}.`)
      if (!f.inReplay) lines.push('  Not in the replay timeline.')
      lines.push(`  Detail: ${f.detail ?? NOT_STATED}`)
      lines.push(`  Recommendation: ${f.recommendation ?? NOT_STATED}`)
      for (const item of f.evidence) lines.push(`  Evidence: ${cite(item)}`)
    }
    add(owlName(owl.agent), lines)
  }

  add(model.tried ? 'Not tried' : 'Not assessed', model.notAssessed.length > 0
    ? model.notAssessed.map((a) => `${owlName(a.agent)}: ${a.check}. ${a.reason ?? 'No reason recorded.'}`)
    : [nothingOpen(model)])

  add('Open questions', model.openQuestions.length > 0
    ? model.openQuestions.map((q) => `${owlName(q.agent)}: ${q.text}`)
    : ['The records hold no recommended action or unmade check.'])

  if (model.scenarios.length > 0) {
    const outcome = (value: boolean | null) => (value === null ? 'not recorded' : value ? 'allowed' : 'refused')
    add('Scenarios', model.scenarios.map((s) => {
      const result = !model.scenariosCompared ? 'Supplied, not compared'
        : s.expected === null || s.observed === null ? 'Not comparable' : s.expected === s.observed ? 'As expected' : 'MISMATCH'
      return `${s.role}, ${s.action}: expected ${outcome(s.expected)}, observed ${outcome(s.observed)}. ${result}.`
    }))
  }
  return sections
}

export function debriefText(model: ReplayModel): string {
  return debrief(model).map((s) => `${s.heading}\n${s.lines.join('\n')}`).join('\n\n') + '\n'
}
