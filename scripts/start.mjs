/** What the double-click files run: checks Node, installs if needed, starts Roadie and opens the browser. */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE = 5173
const API = 8787
const url = `http://localhost:${SITE}`
process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'))

const stop = (message) => { console.error(`\n${message}\n`); process.exit(1) }
const read = (file) => { try { return readFileSync(file, 'utf8') } catch { return null } }

const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 13)) {
  stop(`Roadie needs Node 22.13 or newer, and you have ${process.versions.node}.\nInstall the latest from https://nodejs.org, then open this file again.`)
}

function openBrowser() {
  if (process.env.ROADIE_NO_BROWSER === '1') return
  const [command, args] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd.exe', ['/d', '/c', 'start', url]]
      : ['xdg-open', [url]]
  const fallback = () => console.log(`Open ${url} in your browser.`)
  spawn(command, args, { stdio: 'ignore' }).on('error', fallback)
    .on('exit', (code) => { if (code !== 0) fallback() })
}
/** True once both the site and the server behind it answer. */
async function ready() {
  try {
    const signal = AbortSignal.timeout(3000)
    const [page, home] = await Promise.all([fetch(url, { signal }), fetch(`${url}/api/home`, { signal })])
    return home.ok && (await page.text()).includes('<title>Roadie</title>')
  } catch { return false }
}
const listening = (port, host) => new Promise((done) => {
  const socket = connect({ port, host })
  socket.once('connect', () => { socket.destroy(); done(true) })
  socket.once('error', () => done(false))
})
const inUse = async (port) => (await listening(port, '127.0.0.1')) || listening(port, '::1')

if (await ready()) {
  console.log('Roadie is already running. Opening it in your browser.')
  openBrowser()
} else {
  for (const port of [SITE, API]) {
    if (await inUse(port)) stop(`Another program is using port ${port}, which Roadie needs.\nClose it (or an old Roadie window), then open this file again.`)
  }

  // Install the first time, and again whenever an update changes what's needed.
  const stamp = 'node_modules/.roadie-installed'
  const wanted = read('package-lock.json')
  const fingerprint = () => [process.platform, process.arch, read('package-lock.json')].join('\n')
  const missing = ['vite', 'tsx', 'concurrently'].some(name =>
    !existsSync(`node_modules/.bin/${name}${process.platform === 'win32' ? '.cmd' : ''}`))
  if (missing || wanted === null || read(stamp) !== fingerprint()) {
    console.log('Getting Roadie ready. This takes a minute or two the first time.\n')
    const install = spawnSync('npm install --include=optional --include=dev --no-audit --no-fund', { shell: true, stdio: 'inherit' })
    if (install.status !== 0) stop('The install did not finish. Check your internet connection, then open this file again.')
    writeFileSync(stamp, fingerprint())
  }

  console.log(`\nStarting Roadie at ${url}\nKeep this window open while you learn. To stop, press Ctrl+C or close it.\n`)
  // Ctrl+C reaches the app too; wait for it to finish instead of leaving first.
  let stopping = false
  process.on('SIGINT', () => { stopping = true })
  const app = spawn('npm run dev', { env: { ...process.env, PORT: String(API) }, shell: true, stdio: 'inherit' })
  for (const signal of ['SIGTERM', 'SIGHUP']) process.on(signal, () => { stopping = true; app.kill(signal) })
  app.on('exit', (code) => process.exit(stopping ? 0 : code || 1))

  const deadline = Date.now() + 60_000
  let started = false
  while (!stopping && Date.now() < deadline) {
    if (await listening(API, '127.0.0.1') && await ready()) {
      started = true
      openBrowser()
      break
    }
    await new Promise((r) => setTimeout(r, 400))
  }
  if (!stopping && !started) {
    console.error(`Roadie did not respond within 60 seconds. Check the api and web errors above. If startup finishes later, open ${url} manually.`)
  }
}
