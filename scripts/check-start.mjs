// Run from the project root with ports 5173 and 8787 free.
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

const windows = process.platform === 'win32'
const origin = 'http://localhost:5173'
for (const url of [origin, 'http://127.0.0.1:8787/api/home']) {
  if (await fetch(url).catch(() => null)) throw Error('Close Roadie before this test.')
}
const launcher = spawn(windows ? 'cmd.exe' : process.execPath,
  windows ? ['/d', '/c', 'Start-Windows.bat'] : ['scripts/start.mjs'], {
    detached: !windows, stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, DB_FILE: ':memory:', ROADIE_NO_BROWSER: '1', PORT: '9898' },
  })
try {
  const deadline = Date.now() + 180000
  while (true) {
    assert.equal(launcher.exitCode, null, 'Launcher exited early')
    const api = await fetch('http://127.0.0.1:8787/api/home').catch(() => null)
    const home = api?.ok && await fetch(origin + '/api/home', { signal: AbortSignal.timeout(2000) }).catch(() => null)
    if (home?.ok) break
    assert.ok(Date.now() < deadline, 'Startup timed out')
    await delay(500)
  }
  assert.match(await (await fetch(origin)).text(), /<title>Roadie<\/title>/)
  // An invalid body exercises the real proxy without changing any settings.
  for (const [source, expected] of [[origin, 400], ['https://example.org', 403]]) {
    const result = await fetch(origin + '/api/settings', {
      method: 'POST', headers: { origin: source, 'content-type': 'application/json' }, body: '{}',
    })
    assert.equal(result.status, expected)
  }
  console.log('Launcher and proxy checks passed')
} finally {
  if (launcher.exitCode === null) {
    if (windows) spawnSync('taskkill', ['/pid', String(launcher.pid), '/t', '/f'])
    else process.kill(-launcher.pid, 'SIGTERM')
  }
}
