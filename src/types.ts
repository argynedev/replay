export interface MountOptions {
  /** A parsed report record. It is read defensively, so anything may be passed. */
  report: unknown
  /** The parsed replay record that belongs to the report. */
  replay: unknown
  /** Called with the finding id when a person selects a finding. Not called for a finding without an id. */
  onSelectFinding?: ((id: string) => void) | undefined
  /** True removes playback animation. Left out, the system preference is used and followed. */
  reducedMotion?: boolean | undefined
}

export interface ReplayHandle {
  /** Replaces the named options and keeps the rest. */
  update(next: Partial<MountOptions>): void
  /** Removes everything that was added to the element, with its listeners and timers. Safe to call twice. */
  destroy(): void
}

export type Shape = 'triangle' | 'circle' | 'square' | 'diamond' | 'pentagon' | 'hexagon' | 'star'

export interface Problem {
  code: string
  level: 'error' | 'warning'
  message: string
}

export interface EvidenceView {
  id: string
  /** True when a finding refers to an id that the report does not hold. */
  missing: boolean
  /** Cut in the middle when very long. */
  path: string | null
  /** The whole path, for the one place that shows a single record at a time. */
  fullPath: string | null
  release: string | null
  /** For what FULL SPECTRUM reads of a contract beside two versions: its name, which stands in place of the release. `path` is null if the name says all. */
  contract: string | null
  pointer: string | null
  excerpt: string | null
}

export interface FindingView {
  /** Unique inside one model, even when ids are absent or repeated. */
  key: string
  id: string | null
  agent: string | null
  title: string
  detail: string | null
  impact: string | null
  confidence: string | null
  recommendation: string | null
  evidence: EvidenceView[]
  /** Time of the replay event that shows this finding, if one does. */
  second: number | null
  inReplay: boolean
}

export interface AssessmentView {
  key: string
  id: string | null
  agent: string | null
  check: string
  status: 'assessed' | 'not_assessed' | 'unknown'
  reason: string | null
}

export interface OwlView {
  /** Callsign as recorded, or null for records that name no agent. */
  agent: string | null
  name: string
  /** OWL-01 to OWL-06, or null for a callsign outside the squadron. */
  number: string | null
  shape: Shape
  version: string | null
  scope: string | null
  status: string | null
  findings: FindingView[]
  assessments: AssessmentView[]
}

export interface EventView {
  key: string
  /** Null when the record has no usable time. */
  second: number | null
  agent: string | null
  label: string | null
  findings: FindingView[]
  unknownFindings: string[]
  assessments: AssessmentView[]
  unknownAssessments: string[]
  /** A sentence of its own for an event without a finding. Null where "no finding" says enough. */
  says: string | null
}

export interface ScenarioView {
  role: string
  action: string
  expected: boolean | null
  observed: boolean | null
}

export interface ReplayModel {
  /** False when there is no report to show at all. */
  readable: boolean
  /** False only when the report says `simulation: false`. */
  simulation: boolean
  /** True when the report was read and records no findings and the replay no events. */
  empty: boolean
  missionId: string | null
  service: string | null
  coverage: 'complete' | 'partial' | 'unknown'
  coverageNote: string
  /** True for a report of version 2, which is about one contract. It has one release and compares nothing. */
  contract: boolean
  /** True for a report of two versions with the contract made from them. */
  beside: boolean
  /** True for a report about a copy of one contract that was tried. `contract` is true as well. */
  tried: boolean
  /** Stands where there is no finding. */
  noFindings: string
  releases: { side: 'Base' | 'Head' | 'Contract'; release: string | null; digest: string | null }[]
  findings: FindingView[]
  owls: OwlView[]
  events: EventView[]
  notAssessed: AssessmentView[]
  missingFromReplay: FindingView[]
  /** For a trial without the scenarios that were not tried, because `notAssessed` gives each with its reason. */
  openQuestions: { agent: string | null; text: string; findingKey: string | null }[]
  scenarios: ScenarioView[]
  /** False when the report records that it did not compare its scenarios. */
  scenariosCompared: boolean
  /** A count is null when the report does not hold that list, which is different from zero. */
  counts: { findings: number | null; evidence: number | null; notAssessed: number | null; events: number | null }
  /** The time of the event with the highest finding, or null without one. The replay of a trial opens there. */
  restAt: number | null
  /** Length of the timeline in seconds. */
  duration: number
  /** At most 100 problems, at least one of each kind that occurred. */
  problems: Problem[]
  /** How many further problems there were. */
  problemsNotListed: number
}
