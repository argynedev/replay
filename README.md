# @argyne/replay

A portable renderer for ARGYNE mission replays: a timeline with one lane per OWL, findings grouped by OWL, a finding dialog, and a plain text debrief. Everything shown comes from a v1 report and its replay.

The examples are simulated and the example project is fictional.

The page always carries a label, chosen by the report's `simulation` field:

| `simulation` | Label |
| --- | --- |
| exactly `false` | "Fixed rule checks of the files that were supplied." With a contract beside two versions: "Checks of two versions and of what is published for one contract address." |
| `true` | The simulation label |
| missing or anything else | The simulation label, and a warning that the report does not mark itself as simulated |

No runtime dependencies. The public entry uses no Node modules, so a bundler can ship it to a browser as it is.

```sh
npm install        # development tools only: typescript, @types/node, happy-dom
npm test
npm run typecheck
npm run viewer     # rebuilds examples/viewer.html
```

Node 24 or later. The type definitions are pinned to Node 24.

## Sample viewer

Open [examples/viewer.html](examples/viewer.html) in a browser. It is one file with no network access. It holds the complete, incomplete and seed examples and a deliberately damaged copy, and it can open your own `report.json` and `replay.json`.

## Use

```ts
import { mountReplay } from '@argyne/replay'   // "@argyne/replay": "file:../replay"

const view = mountReplay(element, {
  report,                               // parsed report.json
  replay,                               // parsed replay.json
  onSelectFinding: (id) => {},          // optional
  reducedMotion: undefined,             // optional: left out, the system preference is followed
})
view.update({ report, replay })         // any subset of the options
view.destroy()
```

- The replay is appended to `element`. Other content in the element is left alone.
- `onSelectFinding` is called after the built-in dialog has opened, so a host does not need a dialog of its own. It is not called for a finding without an id.
- `update` with records that give the same result keeps the reader's place. Different records close the dialog and start over.
- The replay opens complete. **Play** starts from the beginning. With reduced motion there is no Play button, and **Previous event** and **Next event** remain.
- A long mission is compressed to at most 45 seconds of playback.

The package ships TypeScript sources. Vite handles them through a `file:` dependency. A TypeScript consumer needs `allowImportingTsExtensions` with `noEmit`, and the `DOM` library.

Styles are added as a `<style>` element inside the mounted element, scoped under `.argr`. A content security policy therefore has to allow inline styles (`style-src 'unsafe-inline'`).

Also exported: `buildModel(report, replay)`, `debrief(model)`, `debriefText(model)`, `simulationLabel(report.simulation, report.version === 2)`, `SIMULATION_LABEL`, `LIVE_LABEL`, `CONTRACT_LABEL` and `replayStyles`.

A report of version 2 is about one contract. It has one entry in `releases`, with the side `Contract`, its evidence says "read from", and nothing speaks of a base, a head or a comparison. `model.contract` is true for it.

## Console

[examples/console-integration.ts](examples/console-integration.ts) reads `GET /v1/missions/{id}/report` and `/replay` with the session token and mounts the result. In a Vue component:

```vue
<script setup lang="ts">
import { mountReplay, type ReplayHandle } from '@argyne/replay'
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'

const props = defineProps<{ report: unknown; replay: unknown }>()
const emit = defineEmits<{ select: [id: string] }>()
const host = useTemplateRef<HTMLElement>('host')
let view: ReplayHandle | undefined

onMounted(() => {
  view = mountReplay(host.value!, { report: props.report, replay: props.replay, onSelectFinding: (id) => emit('select', id) })
})
watch(() => [props.report, props.replay], () => view?.update({ report: props.report, replay: props.replay }))
onBeforeUnmount(() => view?.destroy())
</script>

<template><div ref="host" /></template>
```

The Vue component is an illustration. It has not been run.

## What is shown when records are wrong

The renderer does not replace `validateReport` and `validateReplay` in `@argyne/core`. It reads whatever it is given and lists what it finds wrong.

| Situation | Result |
| --- | --- |
| A finding in the report is not in the replay | Listed under "In the report, not in the replay", and in its OWL's group |
| The replay names an unknown finding or check | Named as unknown in the event. It is not counted |
| Events repeat, or are out of order | Shown once, sorted by time |
| An event has no usable time | Listed last |
| The replay is for another mission | The replay is not used |
| A field or a whole list is missing | Named in the problem list. A missing list counts as "Not listed", never as zero |
| Coverage says complete, but a check was not made, the list of checks is empty, an agent run is not `completed`, or a check or run cannot be read | Shown as partial, with the reason |
| The report records `mission.scenarios` as not assessed | Each scenario reads "Supplied, not compared", with no verdict |
| The records are too large to display | A stated problem in place of the replay. Nothing from them, or from the records shown before, stays on screen |
| No report | The label and the problem, nothing else |

Record text is only ever added as text.

## Size limits

Damaged records cannot make the page much larger than themselves.

- At most 100 problems are listed, at least one of each kind, with a count of the rest. `ReplayModel.problemsNotListed` holds that count.
- Ids and agent names are cut after 128 characters. `onSelectFinding` still receives the whole id.
- A file path, release name or pointer over 300 characters is cut in the middle: its first 180 and last 119 characters stay, around `…`. The finding dialog shows the whole file path. Two names that differ only in the cut middle look the same elsewhere.
- Evidence listed twice by one finding, or a check listed by two events, is shown once and reported.
- The text debrief writes a long evidence record out once and names it after that. The finding dialog shows the whole excerpt and file path, and release names and pointers cut as above.

## Hidden characters

Direction marks and overrides, and blank or invisible fillers, appear as code points such as `[U+202E]`. The marked characters are U+0000-0008, U+000B-001F, U+007F-009F, U+00AD, U+034F, U+061C, U+115F-1160, U+17B4-17B5, U+180B-180E, U+200B, U+200E-200F, U+2028-202E, U+2060-2069, U+2800, U+3164, U+FEFF, U+FFA0, U+FFF9-FFFB, U+E0000-E007F and U+E0100-E01EF.

**Left unmarked:** U+200C, U+200D and U+FE0F, which real scripts and emoji need. Text can therefore differ invisibly by these three. Characters that only look like other characters are not marked either.

## Open questions

The v1 records have no question field. The "Open questions" list holds each finding's recommended action and each check that was not assessed, and the page says so.

## OWLs

All six are the same mint blip. Only the number and callsign tell them apart, so both are written in every label: lane names, event and finding lists, the debrief and the names read by screen readers. On the timeline the blip stands on its OWL's own lane, beside that label.

| Number | Callsign |
| --- | --- |
| OWL-01 | SENTINEL |
| OWL-02 | CORTEX |
| OWL-03 | ORIGIN |
| OWL-04 | MIRROR |
| OWL-05 | NEXUS |
| OWL-06 | DELTA |

## Fixtures

`fixtures/` holds byte-exact copies of the `report.json`, `replay.json` and `report.sha256` files of the `@argyne/core` examples, with their digests in `fixtures/SHA256SUMS`. The tests check the digests, and also compare the bytes with `../core` when it is present.

## Before publishing

This package is not on npm yet. Node does not run TypeScript from inside `node_modules`, so a registry release needs a JavaScript build. MIT licence, see [LICENSE](LICENSE).
