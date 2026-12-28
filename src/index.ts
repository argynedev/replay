/** Public entry of @argyne/replay. Nothing reachable from here imports a Node module or a dependency. */
export { mountReplay } from './mount.ts'
export { buildModel } from './model.ts'
export { debrief, debriefText, SIMULATION_LABEL, type DebriefSection } from './debrief.ts'
export { replayStyles } from './styles.ts'
export type {
  AssessmentView, EventView, EvidenceView, FindingView, MountOptions, OwlView, Problem, ReplayHandle, ReplayModel,
  ScenarioView, Shape,
} from './types.ts'
