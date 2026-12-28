import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('a long report renders on mount and on update', () => {
  const child = fileURLToPath(new URL('large-child.ts', import.meta.url))
  const run = spawnSync(process.execPath, ['--stack-size=120', child, '4000'], { encoding: 'utf8', timeout: 120000 })
  assert.equal(run.status, 0, run.stderr.split('\n').filter((line) => /Error/.test(line)).join('\n'))
  assert.deepEqual(JSON.parse(run.stdout), { first: '4005', second: '7', third: '4005' })
})
