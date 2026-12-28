/** Run by bounds.test.ts with a small heap: a small file must not grow into far more text than it holds. */
import { buildModel, debriefText, mountReplay } from '../src/index.ts'
import { dom, example, one } from './helpers.ts'

const kind = process.argv[2]
const records = example('v1/complete')
if (kind === 'ids') {
  records.report.findings[0].id = 'f'.repeat(500_000)
  for (let i = 0; i < 20_000; i++) records.report.findings[0].evidence.push(`x${i}`)
  const model = buildModel(records.report, records.replay)
  console.log(JSON.stringify({ kept: model.problems.length, ratio: debriefText(model).length / JSON.stringify(records).length }))
} else if (kind === 'paths') {
  // One long path cited by many findings. Each dialog writes it whole, one at a time.
  records.report.evidence[0].path = `${'d/'.repeat(100_000)}Vault.json`
  const [finding] = records.report.findings
  for (let i = 0; i < 2000; i++) {
    records.report.findings.push({ ...finding, id: `extra-${i}` })
    records.replay.events[0].findings.push(`extra-${i}`)
  }
  const page = dom()
  const handle = mountReplay(page.host, records)
  for (const key of ['f0', 'f7', 'f8', 'f9']) one<HTMLButtonElement>(page.host, `[data-finding="${key}"]`).click()
  handle.update(structuredClone(records))
  const whole = one(page.host, 'dialog').textContent!.includes(records.report.evidence[0].path)
  console.log(JSON.stringify({ whole }))
  handle.destroy()
  await page.close()
} else {
  // One long excerpt cited by many findings, then the same records given again.
  records.report.evidence[0].excerpt = 'e'.repeat(200_000)
  const [finding] = records.report.findings
  for (let i = 0; i < 2000; i++) {
    records.report.findings.push({ ...finding, id: `extra-${i}` })
    records.replay.events[0].findings.push(`extra-${i}`)
  }
  const page = dom()
  const handle = mountReplay(page.host, records)
  one<HTMLButtonElement>(page.host, '[data-control="restart"]').click()
  handle.update(structuredClone(records))
  console.log(JSON.stringify({ time: one<HTMLInputElement>(page.host, 'input[type="range"]').value }))
  handle.destroy()
  await page.close()
}
