/** Practice code has no business on the network, so take it away before running any. */
export function lockDown() {
  for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker']) {
    try { Object.defineProperty(self, name, { value: undefined, configurable: false, writable: false }) } catch { /* already locked */ }
  }
}

function same(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]))
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>]
    return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every((k) => k in y && same(x[k], y[k]))
  }
  return a === b
}
export function sameJson(actual: string, expected: string): boolean {
  try { return same(JSON.parse(actual), JSON.parse(expected)) } catch { return false }
}
