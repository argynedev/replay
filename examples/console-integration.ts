/**
 * How a console shows one mission. It reads the two documented routes and hands the records to the
 * renderer. Inside the console, import from '@argyne/replay' instead of '../src/index.ts'.
 */
import { mountReplay, type ReplayHandle } from '../src/index.ts'

export interface ConsoleReplayOptions {
  /** For example http://127.0.0.1:8787 */
  apiBase: string
  /** The demo session token. */
  token: string
  missionId: string
  /** Abort when the view closes, so a late answer is not mounted. */
  signal?: AbortSignal
  onSelectFinding?: (id: string) => void
  fetch?: typeof fetch
}

export async function showMissionReplay(element: Element, options: ConsoleReplayOptions): Promise<ReplayHandle> {
  const send = options.fetch ?? fetch
  const read = async (part: 'report' | 'replay'): Promise<unknown> => {
    const url = `${options.apiBase}/v1/missions/${encodeURIComponent(options.missionId)}/${part}`
    const response = await send(url, {
      headers: { authorization: `Bearer ${options.token}` },
      ...(options.signal && { signal: options.signal }),
    })
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: { message?: string } } | null
      throw new Error(body?.error?.message ?? `The ${part} could not be loaded (HTTP ${response.status}).`)
    }
    return response.json()
  }
  const [report, replay] = await Promise.all([read('report'), read('replay')])
  options.signal?.throwIfAborted()
  return mountReplay(element, { report, replay, onSelectFinding: options.onSelectFinding })
}
