import 'dotenv/config'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { openPracticeDatabase } from '../server/practice.mjs'
import { createApp } from '../server/app.mjs'
import { createAdministrator } from './admin-prompt.mjs'

const { version: edition } = JSON.parse(
  readFileSync(new URL('../edition.json', import.meta.url), 'utf8')
)
const folder = resolve(homedir(), '.accesslearn-681', 'classroom')
const url = 'http://127.0.0.1:6810'
const staticDir = resolve('dist')
let db, app, closing
// Reserve the fixed loopback port before opening the single-user data store.
// A second launcher must never open the same files concurrently.
const server = createServer((req, res) => {
  if (req.headers.host !== '127.0.0.1:6810') return res.writeHead(403).end()
  if (!app)
    return res
      .writeHead(503, { 'Retry-After': '2' })
      .end('AccessLearn is starting. Refresh in a moment.')
  app(req, res)
})
async function stop() {
  if (closing) return closing
  closing = (async () => {
    if (server.listening) await new Promise((done) => server.close(done))
    await db?.close()
  })()
  return closing
}
try {
  if (!existsSync(resolve(staticDir, 'index.html'))) throw new Error('Run npm.cmd run build first.')
  server.listen(6810, '127.0.0.1')
  await once(server, 'listening')
  console.log('Opening the separate local practice database…')
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  db = await openPracticeDatabase(folder, edition)
  if (process.argv.includes('--admin')) await createAdministrator(db)
  app = createApp(db, {
    edition,
    production: false,
    trustProxy: 0,
    origins: [url],
    allowRegistration: true,
    staticDir,
  })
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, async () => {
      await stop()
      process.exit(0)
    })
  console.log('AccessLearn Campus is ready at ' + url)
  console.log('Local practice data stays in ' + folder + '. Use test accounts only.')
  console.log(
    'Press Ctrl+C to stop. To add a demo administrator, stop first and run npm.cmd run demo:admin.'
  )
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    spawn('explorer.exe', [url], { stdio: 'ignore', detached: true })
      .on('error', () => console.log('Open ' + url + ' in your browser.'))
      .unref()
  }
} catch (error) {
  console.error(
    error.code === 'EADDRINUSE' ? 'Port 6810 is busy. Close the other demo window first.' : error.message
  )
  await stop()
  process.exitCode = 1
}
