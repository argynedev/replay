import assert from 'node:assert/strict'
import { test } from 'node:test'
import { showMissionReplay } from '../examples/console-integration.ts'
import { dom, example, one } from './helpers.ts'

test('reads both routes with the token and mounts them', async (t) => {
  const page = dom()
  t.after(() => page.close())
  const records = example()
  const asked: string[] = []
  const send = (async (url: string, init: RequestInit) => {
    asked.push(`${url} ${(init.headers as Record<string, string>)['authorization']}`)
    return Response.json(url.endsWith('/report') ? records.report : records.replay)
  }) as typeof fetch
  const handle = await showMissionReplay(page.host, { apiBase: 'http://127.0.0.1:8787', token: 'demo', missionId: 'a/b', fetch: send })
  assert.deepEqual(asked.sort(), ['http://127.0.0.1:8787/v1/missions/a%2Fb/replay Bearer demo', 'http://127.0.0.1:8787/v1/missions/a%2Fb/report Bearer demo'])
  assert.ok(one(page.host, '.argr'))
  handle.destroy()
})

test('passes on the API error and mounts nothing', async (t) => {
  const page = dom()
  t.after(() => page.close())
  const send = (async () => Response.json({ error: { code: 'not_found', message: 'No such mission' } }, { status: 404 })) as typeof fetch
  await assert.rejects(showMissionReplay(page.host, { apiBase: '', token: 't', missionId: 'm', fetch: send }), /No such mission/)
  assert.equal(page.host.childElementCount, 0)
})
