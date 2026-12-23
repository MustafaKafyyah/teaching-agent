import type { CodeRun, CodeTest } from '../../shared/types.ts'

export interface TestOutcome { call: string; expected: string; actual: string; ok: boolean }
export interface RunReport { outcomes: TestOutcome[]; error: string | null }

export const canRun = (language: string) => language === 'javascript' || language === 'python'

let python: Worker | null = null
/** Runs code against its checks in a background worker, which is killed if it never finishes. */
export function runTests(language: string, code: string, tests: CodeTest[]): Promise<RunReport> {
  const isPython = language === 'python'
  const worker = isPython
    ? (python ??= new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' }))
    : new Worker(new URL('./js.worker.ts', import.meta.url), { type: 'module' })
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>
    const finish = (r: RunReport, kill: boolean) => {
      clearTimeout(timer)
      worker.onmessage = worker.onerror = null
      if (kill || !isPython) worker.terminate()
      if (kill && isPython) python = null
      resolve(r)
    }
    const limit = (ms: number, error: string) => {
      clearTimeout(timer)
      timer = setTimeout(() => finish({ outcomes: [], error }, true), ms)
    }
    // Python itself has to load the first time, so its clock starts once it's ready.
    if (isPython) limit(60_000, "Python couldn't load in this browser.")
    else limit(5_000, 'Stopped after 5 seconds. Is there a loop that never ends?')
    worker.onmessage = (e: MessageEvent<{ ready: true } | RunReport>) => {
      if ('ready' in e.data) limit(8_000, 'Stopped after 8 seconds. Is there a loop that never ends?')
      else finish(e.data, false)
    }
    worker.onerror = (e) => finish({ outcomes: [], error: e.message || 'The code runner failed to start.' }, true)
    worker.postMessage({ code, tests })
  })
}

export const describeRun = (r: RunReport): string =>
  [r.error, ...r.outcomes.map((o) => `${o.ok ? 'PASS' : 'FAIL'} ${o.call} → ${o.actual} (expected ${o.expected})`)].filter(Boolean).join('\n')

/**
 * Tests are written by the AI, so they can be wrong. When something fails, the
 * reference solution has to pass before a failure is held against the learner.
 */
export async function judge(language: string, code: string, tests: CodeTest[], solution: () => Promise<string>): Promise<{ run: CodeRun; report: RunReport | null }> {
  const unrun = { run: { ran: false, passed: 0, total: 0, output: '' }, report: null }
  if (!canRun(language) || !tests.length) return unrun
  const report = await runTests(language, code, tests)
  const passed = report.outcomes.filter((o) => o.ok).length
  if (passed < tests.length) {
    const reference = await runTests(language, await solution(), tests)
    if (reference.outcomes.filter((o) => o.ok).length < tests.length) return unrun
  }
  return { run: { ran: true, passed, total: tests.length, output: describeRun(report) }, report }
}
