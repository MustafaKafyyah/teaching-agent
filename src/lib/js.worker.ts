import type { CodeTest } from '../../shared/types.ts'
import { lockDown, sameJson } from './worker-shared.ts'

lockDown()
self.onmessage = async (e: MessageEvent<{ code: string; tests: CodeTest[] }>) => {
  const { code, tests } = e.data
  const outcomes = []
  let error: string | null = null
  try { new Function(code) } catch (err) { error = String(err) }
  if (!error) {
    for (const t of tests) {
      try {
        const value = await new Function(`${code}\n;return (${t.call}\n)`)()
        const actual = JSON.stringify(value) ?? 'undefined'
        outcomes.push({ ...t, actual, ok: sameJson(actual, t.expected) })
      } catch (err) {
        outcomes.push({ ...t, actual: String(err), ok: false })
      }
    }
  }
  self.postMessage({ outcomes, error })
}
