import type { CodeTest } from '../../shared/types.ts'
import { lockDown, sameJson } from './worker-shared.ts'

const HARNESS = `
import json
def _run(code, calls):
    space = {"__name__": "practice"}
    try:
        exec(compile(code, "your code", "exec"), space)
    except BaseException as e:
        return json.dumps({"error": f"{type(e).__name__}: {e}", "values": []})
    out = []
    for call in calls:
        try:
            value = eval(call, space)
            if isinstance(value, (set, frozenset)): value = sorted(value)
            out.append(json.dumps(value))
        except BaseException as e:
            out.append(f"{type(e).__name__}: {e}")
    return json.dumps({"error": None, "values": out})
_run
`
type Run = (code: string, calls: unknown) => string

async function boot(): Promise<{ run: Run; toPy: (v: unknown) => unknown }> {
  const base = `${self.location.origin}/pyodide/`
  const { loadPyodide } = await import(/* @vite-ignore */ `${base}pyodide.mjs`)
  const py = await loadPyodide({ indexURL: base })
  py.setStdout({ batched: () => {} })
  const run = py.runPython(HARNESS)
  lockDown()
  return { run, toPy: py.toPy }
}
let ready: ReturnType<typeof boot> | null = null

self.onmessage = async (e: MessageEvent<{ code: string; tests: CodeTest[] }>) => {
  const { code, tests } = e.data
  try {
    const py = await (ready ??= boot())
    self.postMessage({ ready: true })
    const { error, values } = JSON.parse(py.run(code, py.toPy(tests.map((t) => t.call)))) as { error: string | null; values: string[] }
    self.postMessage({ error, outcomes: error ? [] : tests.map((t, i) => ({ ...t, actual: values[i], ok: sameJson(values[i], t.expected) })) })
  } catch (err) {
    ready = null
    self.postMessage({ error: `Python couldn't start: ${err}`, outcomes: [] })
  }
}
