import { count, debrief, evidenceLine, nothingOpen, NOT_STATED, problemsNotListed, releaseLabel, simulationLabel, TRIAL_LINE } from './debrief.ts'
import { makeDom, type Child } from './dom.ts'
import { buildModel, unreadableModel } from './model.ts'
import { opened, play, revealed, seek, sliderStep, sliderValue, step, tick, type Playback } from './playback.ts'
import { replayStyles } from './styles.ts'
import { clock, plural, short } from './text.ts'
import type { EventView, FindingView, MountOptions, OwlView, ReplayHandle, ReplayModel } from './types.ts'

const TICK_MS = 100

/** A record that several others share is written once, so this grows with the records and no faster. */
function fingerprint(model: ReplayModel): string {
  const seen = new Map<object, number>()
  return JSON.stringify(model, (_, value: unknown) => {
    if (value === null || typeof value !== 'object') return value
    const at = seen.get(value)
    if (at !== undefined) return at
    seen.set(value, seen.size)
    return value
  })
}

function sameModel(a: ReplayModel, b: ReplayModel): boolean {
  try {
    return fingerprint(a) === fingerprint(b)
  } catch {
    return false
  }
}
let mounts = 0

/** Renders a mission replay inside `element`, after whatever the element already holds. */
export function mountReplay(element: Element, options: MountOptions): ReplayHandle {
  const doc = element?.ownerDocument
  if (!doc) throw new TypeError('mountReplay needs a DOM element')
  const win = doc.defaultView!
  const { h, fill, shape } = makeDom(doc)
  const prefix = `argr${++mounts}`

  let current: MountOptions = { ...options }
  let model = buildModel(current.report, current.replay)
  /** A trial rests on its highest finding. Everything else opens with the whole mission. */
  const first = (): Playback => (model.tried && model.restAt !== null ? seek(model.restAt, model.duration) : opened(model.duration))
  let state: Playback = first()
  let timer: number | undefined
  let listeners = new AbortController()
  let destroyed = false
  let openKey: string | null = null
  let opener: HTMLElement | null = null
  let paint: () => void = () => {}
  let closeDialog: () => void = () => {}

  const motion = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : null
  const reduced = () => current.reducedMotion ?? motion?.matches ?? false

  const root = h('div', { class: 'argr', role: 'region', 'aria-labelledby': `${prefix}-title`, tabindex: '-1' })
  const on = (target: EventTarget, type: string, handler: (event: Event) => void) => {
    target.addEventListener(type, handler, { signal: listeners.signal })
  }

  function stop() {
    if (timer !== undefined) win.clearInterval(timer)
    timer = undefined
  }
  function setState(next: Playback) {
    state = next
    if (!state.playing) stop()
    else if (timer === undefined) {
      timer = win.setInterval(() => setState(tick(state, TICK_MS / 1000, model.duration)), TICK_MS)
    }
    paint()
  }

  /** Not the disabled attribute: that would drop the keyboard focus of the button just pressed. */
  const available = (button: HTMLButtonElement, usable: boolean) => {
    if (usable) button.removeAttribute('aria-disabled')
    else button.setAttribute('aria-disabled', 'true')
  }

  const owlOf = (agent: string | null): OwlView => model.owls.find((owl) => owl.agent === agent)!
  const owlName = (owl: OwlView) => h('span', { class: 'argr-owlname' }, shape(owl.shape), owl.name, owl.number !== null && h('small', {}, owl.number))
  const owlLabel = (owl: OwlView) => (owl.number ? `${owl.name} ${owl.number}` : owl.name)

  function findingButton(finding: FindingView, context: string): HTMLButtonElement {
    const button = h('button', { type: 'button', class: 'argr-finding', 'aria-haspopup': 'dialog', 'data-finding': finding.key, 'data-context': context },
      h('span', {}, finding.title),
      h('span', { class: 'argr-meta' },
        `Impact ${finding.impact ?? 'not stated'} · confidence ${finding.confidence ?? 'not stated'} · ${plural(finding.evidence.length, 'evidence record')}`),
      !finding.inReplay && h('span', { class: 'argr-meta argr-flag' }, 'Not in the replay timeline'),
    )
    return button
  }

  function problemsBlock(): Child {
    if (model.problems.length === 0) return null
    return h('section', { class: 'argr-problems', 'aria-labelledby': `${prefix}-problems` },
      h('h3', { id: `${prefix}-problems` }, `Problems in these records (${model.problems.length + model.problemsNotListed})`),
      h('p', {}, 'Parts of this replay may be missing or wrong. Check the report itself before relying on it.'),
      h('ul', {}, model.problems.map((p) => h('li', { 'data-problem': p.code }, `${p.level === 'error' ? 'Error' : 'Warning'}: ${p.message}`))),
      model.problemsNotListed > 0 && h('p', {}, problemsNotListed(model.problemsNotListed)),
    )
  }

  const open = model.tried ? 'Not tried' : 'Not assessed'
  function header(): Child[] {
    return [
      h('style', {}, replayStyles),
      h('h2', { id: `${prefix}-title` }, 'Mission replay'),
      h('p', { class: 'argr-sim' }, simulationLabel(model.simulation, model.contract, model.beside, model.tried)),
      model.tried && h('p', { class: 'argr-meta' }, TRIAL_LINE),
      model.readable && h('p', { class: 'argr-muted' },
        `Mission ${model.missionId ?? 'not recorded'} · ${model.service ?? 'service not recorded'}${model.tried ? '' : ` · coverage ${model.coverage}`}`),
    ]
  }

  function countsBlock(): HTMLElement {
    const item = (label: string, value: number | null, name: string) =>
      h('li', { 'data-count': name }, h('strong', {}, count(value)), label)
    return h('ul', { class: 'argr-counts', 'aria-label': 'Counts' },
      item('Findings', model.counts.findings, 'findings'),
      item(open, model.counts.notAssessed, 'not-assessed'),
      item('Evidence records', model.counts.evidence, 'evidence'),
      item('OWLs', model.owls.filter((owl) => owl.number !== null).length, 'owls'),
      item('Replay events', model.counts.events, 'events'),
    )
  }

  /** The timeline and the map. Returns the section and the function that follows playback. */
  function replayBlock(): { section: HTMLElement; update: () => void } {
    const { duration, events } = model
    const times = events.map((event) => event.second)
    const at = (second: number) => `${duration > 0 ? (second / duration) * 100 : 0}%`
    const currentEvent = () => events.findLast((event) => event.second !== null && event.second <= state.time)
    const describe = (event: EventView) => {
      const n = event.findings.length + event.unknownFindings.length
      return `${owlLabel(owlOf(event.agent))}, ${clock(event.second)}, ${event.label ?? 'no label recorded'}, ${n === 0 && event.says !== null ? event.says.replace(/\.$/, '') : plural(n, 'finding')}`
    }

    const button = (name: string, label: string, run: () => void) => {
      const b = h('button', { type: 'button', 'data-control': name }, label)
      on(b, 'click', () => {
        if (b.getAttribute('aria-disabled') === 'true') return
        run()
        announce()
      })
      return b
    }
    const restart = button('restart', 'To start', () => setState(seek(0, duration)))
    const previous = button('previous', 'Previous event', () => setState(step(state, times, -1)))
    const playButton = button('play', 'Play', () => setState(state.playing ? { ...state, playing: false } : play(state, duration)))
    const next = button('next', 'Next event', () => setState(step(state, times, 1)))
    const all = button('all', 'Show all', () => setState(opened(duration)))
    const time = h('span', { class: 'argr-time' })
    const range = h('input', { type: 'range', min: '0', max: String(duration), step: sliderStep(duration), 'aria-label': 'Replay time' })
    on(range, 'input', () => setState(seek(Number(range.value), duration)))
    on(range, 'change', () => announce())
    const live = h('p', { class: 'argr-sr', 'aria-live': 'polite' })
    const announce = () => {
      const second = currentEvent()?.second
      live.textContent = state.playing ? ''
        : state.time >= duration ? 'Showing the whole mission.'
          : second === undefined ? 'Before the first event.'
            : events.filter((event) => event.second === second).map(describe).join('. ')
    }

    const marks: { element: HTMLElement; second: number }[] = []
    const lanes = model.owls.map((owl) => {
      const head = h('span', { class: 'argr-head', 'aria-hidden': 'true' })
      const flyer = h('span', { class: 'argr-owl', 'aria-hidden': 'true' }, shape(owl.shape))
      const own = events.filter((event) => event.agent === owl.agent && event.second !== null)
      const buttons = own.map((event) => {
        const mark = h('button', { type: 'button', class: 'argr-mark', 'aria-label': `${describe(event)}. Go to this moment` }, shape(owl.shape))
        mark.style.left = at(event.second!)
        on(mark, 'click', () => { setState(seek(event.second!, duration)); announce() })
        marks.push({ element: mark, second: event.second! })
        return mark
      })
      const row = h('li', { class: 'argr-lane', 'data-owl': short(owl.agent ?? '') },
        owlName(owl),
        h('div', { class: 'argr-track' }, head, flyer, buttons),
      )
      return { row, head, flyer, own }
    })

    const items = events.map((event) => {
      const owl = owlOf(event.agent)
      const upcoming = h('span', { class: 'argr-sr' })
      const li = h('li', { 'data-event': event.key },
        h('p', {}, h('span', { class: 'argr-time' }, `${clock(event.second)} `), owlName(owl), upcoming),
        h('p', {}, event.label ?? 'No label recorded'),
        event.says !== null && h('p', { class: 'argr-meta' }, event.says),
        event.findings.map((finding) => findingButton(finding, 'timeline')),
        event.unknownFindings.map((id) => h('p', { class: 'argr-flag' }, `Unknown finding ${id}: not in the report`)),
        event.assessments.map((a) => h('p', { class: a.status === 'assessed' ? 'argr-meta' : 'argr-meta argr-flag' },
          `${a.status === 'assessed' ? model.tried ? 'Tried' : 'Assessed' : a.status === 'not_assessed' ? open : 'Status unknown'}: ${a.check}`)),
        event.unknownAssessments.map((id) => h('p', { class: 'argr-flag' }, `Unknown check ${id}: not in the report`)),
      )
      return { li, event, upcoming }
    })

    const update = () => {
      const still = reduced()
      const shown = currentEvent()?.second
      playButton.textContent = state.playing ? 'Pause' : 'Play'
      available(playButton, duration > 0)
      available(restart, duration > 0)
      available(all, duration > 0 && (state.time < duration || state.playing))
      available(previous, times.some((t) => t !== null && t < state.time))
      available(next, times.some((t) => t !== null && t > state.time))
      if (still && doc.activeElement === playButton) {
        const usable = [next, previous, restart].find((b) => b.getAttribute('aria-disabled') !== 'true')
        ;(usable ?? root).focus()
      }
      playButton.hidden = still
      range.value = String(sliderValue(state.time, duration))
      range.disabled = duration === 0
      range.setAttribute('aria-valuetext', `${clock(state.time)} of ${clock(duration)}`)
      time.textContent = `${clock(state.time)} / ${clock(duration)}`
      for (const lane of lanes) {
        lane.head.style.left = at(state.time)
        const last = lane.own.findLast((event) => event.second! <= state.time)
        lane.flyer.style.left = at(last?.second ?? 0)
      }
      for (const mark of marks) mark.element.classList.toggle('argr-upcoming', !revealed(mark.second, state.time))
      for (const item of items) {
        const later = !revealed(item.event.second, state.time)
        item.li.classList.toggle('argr-upcoming', later)
        item.li.classList.toggle('argr-current', item.event.second === shown && state.time < duration)
        item.upcoming.textContent = later ? ' (not reached yet)' : ''
      }
      if (state.playing) live.textContent = ''
    }

    const section = h('section', { 'aria-labelledby': `${prefix}-replay` },
      h('h3', { id: `${prefix}-replay` }, 'Replay'),
      events.length === 0
        ? h('p', {}, 'There are no replay events to show.')
        : h('div', {},
          h('div', { class: 'argr-controls', role: 'group', 'aria-label': 'Playback' }, restart, previous, playButton, next, all, time),
          range, live,
          h('ul', { class: 'argr-map', 'aria-label': 'Timeline by OWL' }, lanes.map((lane) => lane.row)),
          h('h4', { class: 'argr-owlblock' }, 'Events'),
          h('ol', { class: 'argr-events' }, items.map((item) => item.li)),
        ),
      model.counts.events !== null && model.missingFromReplay.length > 0 && missingBlock(),
    )
    return { section, update }
  }

  function missingBlock(): HTMLElement {
    return h('div', { class: 'argr-missing' },
      h('h4', { class: 'argr-flag argr-owlblock' }, `In the report, not in the replay (${model.missingFromReplay.length})`),
      model.missingFromReplay.map((finding) => findingButton(finding, 'missing')),
    )
  }

  function findingsBlock(): HTMLElement {
    return h('section', { 'aria-labelledby': `${prefix}-findings` },
      h('h3', { id: `${prefix}-findings` }, `Findings by OWL (${count(model.counts.findings)})`),
      model.findings.length === 0 && h('p', {}, model.counts.findings === null
        ? 'The findings could not be read.'
        : model.noFindings),
      model.owls.map((owl) => h('div', { class: 'argr-owlblock', 'data-group': short(owl.agent ?? '') },
        h('h4', {}, owlName(owl), ` ${plural(owl.findings.length, 'finding')}`),
        owl.scope !== null && h('p', { class: 'argr-muted' },
          `${owl.scope} · version ${owl.version ?? 'not recorded'} · run ${owl.status ?? 'status not recorded'}`),
        owl.findings.map((finding) => findingButton(finding, 'owl')),
      )),
    )
  }

  function listBlock(name: string, title: string, lines: Child[], none: string, note?: string): HTMLElement {
    return h('section', { 'aria-labelledby': `${prefix}-${name}`, 'data-section': name },
      h('h3', { id: `${prefix}-${name}` }, title),
      note !== undefined && h('p', { class: 'argr-muted' }, note),
      lines.length === 0 ? h('p', {}, none) : h('ul', {}, lines.map((line) => h('li', {}, line))),
    )
  }

  function summaryBlocks(): Child[] {
    const name = (agent: string | null) => (model.owls.some((o) => o.agent === agent) ? owlLabel(owlOf(agent)) : 'No agent recorded')
    return [
      listBlock('not-assessed', `${open} (${count(model.counts.notAssessed)})`,
        model.notAssessed.map((a) => `${name(a.agent)}: ${a.check}. ${a.reason ?? 'No reason recorded.'}`),
        nothingOpen(model)),
      listBlock('questions', `Open questions (${model.openQuestions.length})`,
        model.openQuestions.map((q) => `${name(q.agent)}: ${q.text}`),
        'The records hold no recommended action or unmade check.',
        model.tried ? undefined : 'The records have no separate question field. These are their recommended actions and unmade checks.'),
      h('section', { 'aria-labelledby': `${prefix}-coverage`, 'data-section': 'coverage' },
        h('h3', { id: `${prefix}-coverage` }, model.tried ? 'What was tried' : `Coverage: ${model.coverage}`),
        h('p', {}, model.coverageNote),
        model.releases.map((r) => h('p', { class: 'argr-meta' },
          `${releaseLabel(r.side)} ${r.release ?? 'not recorded'} · SHA-256 ${r.digest ?? 'not recorded'}`)),
      ),
      model.scenarios.length > 0 && listBlock('scenarios', `Scenarios (${model.scenarios.length})`,
        debrief(model).find((s) => s.heading === 'Scenarios')!.lines, ''),
      h('details', { class: 'argr-debrief', open: '' },
        h('summary', {}, 'Plain text debrief'),
        debrief(model).map((section) => [h('h4', {}, section.heading), section.lines.map((line) => h('p', {}, line))]),
      ),
    ]
  }

  function dialogBlock(): { dialog: HTMLDialogElement; close: () => void } {
    const title = h('h3', { id: `${prefix}-dialog-title` })
    const close = h('button', { type: 'button', 'data-control': 'close' }, 'Close')
    const body = h('div', { class: 'argr-dialogbody', tabindex: '0', role: 'group', 'aria-label': 'Finding details' })
    const dialog = h('dialog', { 'aria-labelledby': `${prefix}-dialog-title`, 'aria-modal': 'true' },
      h('div', { class: 'argr-dialoghead' }, title, close), body)

    const closed = () => {
      if (openKey === null) return
      const back = opener?.isConnected ? opener : root.querySelector<HTMLElement>(`[data-finding="${openKey}"]`)
      openKey = null
      opener = null
      ;(back ?? root).focus()
    }
    const shut = () => {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close()
      dialog.removeAttribute('open')
      closed()
    }
    on(close, 'click', () => shut())
    on(dialog, 'cancel', (event) => { event.preventDefault(); shut() })
    on(dialog, 'close', () => { if (!dialog.open) closed() })
    // A drag that starts or ends inside also sends its click to the dialog element itself.
    let outside = false
    on(dialog, 'pointerdown', (event) => { outside = event.target === dialog })
    on(dialog, 'pointerup', (event) => { outside &&= event.target === dialog })
    on(dialog, 'click', (event) => {
      if (outside && event.target === dialog) shut()
      outside = false
    })
    on(dialog, 'keydown', (event) => {
      const { key, shiftKey } = event as KeyboardEvent
      if (key === 'Escape') { event.preventDefault(); shut() }
      if (key !== 'Tab') return
      // Focus stays in the dialog, also where showModal is not available.
      const stops = [close, body]
      const index = stops.indexOf(doc.activeElement as HTMLButtonElement)
      event.preventDefault()
      stops[(index + (shiftKey ? -1 : 1) + stops.length) % stops.length]!.focus()
    })

    on(root, 'click', (event) => {
      const button = (event.target as Element).closest?.<HTMLElement>('[data-finding]')
      if (!button) return
      const finding = model.findings.find((f) => f.key === button.dataset['finding'])
      if (!finding) return
      if (state.playing) setState({ ...state, playing: false })
      const owl = model.owls.find((o) => o.agent === finding.agent)!
      title.textContent = finding.title
      const row = (label: string, value: Child) => [h('dt', {}, label), h('dd', {}, value)]
      body.replaceChildren(
        h('dl', {},
          ...row('Agent', owlName(owl)),
          ...row('Impact', finding.impact ?? NOT_STATED),
          ...row('Confidence', finding.confidence ?? NOT_STATED),
          ...row('Detail', finding.detail ?? NOT_STATED),
          ...row('Recommendation', finding.recommendation ?? NOT_STATED),
          ...row('Finding id', finding.id === null ? NOT_STATED : short(finding.id)),
          ...row('Replay', finding.inReplay ? clock(finding.second) : 'Not in the replay timeline'),
        ),
        h('h4', { class: 'argr-owlblock' }, `Evidence (${finding.evidence.length})`),
        h('p', { class: 'argr-flag' }, finding.evidence.length === 0 ? 'This finding refers to no evidence.' : ''),
        h('ul', {}, finding.evidence.map((item) => h('li', { class: 'argr-evidence', 'data-evidence': item.id },
          item.missing
            ? h('p', { class: 'argr-flag' }, evidenceLine(item))
            : h('dl', { class: 'argr-mono' },
              ...(item.contract !== null && item.path === null ? [] : row('File', item.fullPath ?? NOT_STATED)),
              ...row(model.contract || item.contract !== null ? `Read from` : 'Release', item.contract ?? item.release ?? NOT_STATED),
              item.pointer !== null ? h('dt', {}, 'Location') : null,
              item.pointer !== null ? h('dd', {}, item.pointer === '' ? 'Whole value' : item.pointer) : null,
              item.excerpt !== null ? h('dt', {}, 'Excerpt') : null,
              item.excerpt !== null ? h('dd', {}, item.excerpt === '' ? 'Empty' : item.excerpt) : null,
            ),
        ))),
      )
      opener = button
      openKey = finding.key
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal()
        else dialog.setAttribute('open', '')
      }
      body.scrollTop = 0
      close.focus()
      // Last, so the host may move focus or destroy the replay from the callback.
      if (finding.id !== null) current.onSelectFinding?.(finding.id)
    })
    return { dialog, close: shut }
  }

  function build(): { parts: Child[]; paint: () => void; close: () => void } {
    if (!model.readable) return { parts: [header(), problemsBlock()], paint: () => {}, close: () => {} }
    const replay = replayBlock()
    const dialog = dialogBlock()
    return {
      parts: [
        header(), problemsBlock(), countsBlock(),
        model.empty && h('p', { class: 'argr-flag' }, 'This mission is empty: it records no findings and no replay events.'),
        replay.section, findingsBlock(), summaryBlocks(), dialog.dialog,
      ],
      paint: replay.update,
      close: dialog.close,
    }
  }

  function show() {
    listeners.abort()
    listeners = new AbortController()
    openKey = null
    opener = null
    const view = build()
    root.replaceChildren()
    fill(root, view.parts)
    paint = view.paint
    closeDialog = view.close
    root.classList.toggle('argr-still', reduced())
    paint()
  }

  /** Shows the records, or says that they cannot be shown. Never leaves an empty or older page. */
  function render() {
    const held = root.contains(doc.activeElement)
    try {
      show()
    } catch {
      stop()
      model = unreadableModel([{
        code: 'render-failed', level: 'error',
        message: 'These records could not be displayed, possibly because they are too large. Nothing from them is shown.',
      }], model.simulation, model.contract, model.beside, model.tried)
      state = opened(0)
      show()
    }
    if (held) root.focus()
  }

  const motionChanged = () => {
    if (destroyed) return
    root.classList.toggle('argr-still', reduced())
    if (reduced() && state.playing) setState({ ...state, playing: false })
    else paint()
  }
  motion?.addEventListener?.('change', motionChanged)

  render()
  element.append(root)

  return {
    update(next) {
      if (destroyed) return
      current = { ...current, ...next }
      if ('report' in next || 'replay' in next) {
        const rebuilt = buildModel(current.report, current.replay)
        // The same records keep the reader's place.
        if (!sameModel(rebuilt, model)) {
          closeDialog()
          model = rebuilt
          stop()
          state = first()
          render()
        }
      }
      if ('reducedMotion' in next) motionChanged()
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      stop()
      closeDialog()
      listeners.abort()
      motion?.removeEventListener?.('change', motionChanged)
      root.remove()
    },
  }
}
