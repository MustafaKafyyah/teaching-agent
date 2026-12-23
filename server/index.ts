import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { app } from './app.ts'

app.use('/pyodide/*', serveStatic({ root: './node_modules/pyodide', rewriteRequestPath: (p) => p.replace(/^\/pyodide/, '') }))
if (process.argv.includes('--built')) {
  if (!existsSync('dist/index.html')) {
    console.error('Run `npm run build` first.')
    process.exit(1)
  }
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('/*', serveStatic({ path: './dist/index.html' }))
}

const port = Number(process.env.PORT ?? 8787)
// Only this computer can reach it.
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`Tutor server on http://localhost:${port}`))
