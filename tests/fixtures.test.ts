import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { bytes, FOLDERS, read, root } from './helpers.ts'

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
const listed = read('fixtures/SHA256SUMS').trim().split('\n').map((line) => {
  const [digest, path] = line.split(/\s+/)
  return { digest: digest!, path: path!.replace(/^\.\//, '') }
})

test('vendored fixtures have their recorded digests', () => {
  assert.equal(listed.length, 9)
  for (const { digest, path } of listed) assert.equal(sha256(bytes(`fixtures/${path}`)), digest, path)
})

test('each report matches its report.sha256, including the locked seed vector', () => {
  for (const folder of FOLDERS) {
    assert.equal(sha256(bytes(`fixtures/${folder}/report.json`)), read(`fixtures/${folder}/report.sha256`).trim(), folder)
  }
  assert.equal(sha256(bytes('fixtures/seed/report.json')), '06e44239f6ccef5c595065834625a364777edefabc7ca1dfe31f9e2eb0aa1040')
})

const core = new URL('../core/fixtures/', root)
test('vendored fixtures are byte-exact copies of core', { skip: existsSync(core) ? false : 'core is not beside this package' }, () => {
  for (const { path } of listed) assert.deepEqual(bytes(`fixtures/${path}`), readFileSync(new URL(path, core)), path)
})
