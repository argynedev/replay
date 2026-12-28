/** Run by large.test.ts with a reduced stack, so a long list passed as arguments overflows without a huge report. */
import { mountReplay } from '../src/index.ts'
import { dom, example, one } from './helpers.ts'

const count = Number(process.argv[2])
const records = example()
const [finding] = records.report.findings
for (let i = 0; i < count; i++) {
  records.report.findings.push({ ...finding, id: `extra-${i}` })
  records.replay.events[0].findings.push(`extra-${i}`)
}
const page = dom()
const shown = () => one(page.host, '[data-count="findings"] strong').textContent
const handle = mountReplay(page.host, records)
const first = shown()
handle.update(example('v1/complete'))
const second = shown()
handle.update(records)
console.log(JSON.stringify({ first, second, third: shown() }))
handle.destroy()
await page.close()
