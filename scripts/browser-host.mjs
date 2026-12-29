import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createApp } from '../server/app.mjs'
import { openPracticeDatabase } from '../server/practice.mjs'

export function browserPath() {
  const windows = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .flatMap((root) => [
      resolve(root, 'Google/Chrome/Application/chrome.exe'),
      resolve(root, 'Microsoft/Edge/Application/msedge.exe'),
    ])
  const path = [
    process.env.CHROME_PATH,
    ...windows,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((file) => file && existsSync(file))
  if (!path) throw new Error('Set CHROME_PATH to your Chrome, Chromium or Edge executable.')
  return path
}

// Browser verification is isolated from both the demo folder and DATABASE_URL.
export async function browserHost() {
  const db = await openPracticeDatabase()
  let handler
  const server = createServer((req, res) => (handler ? handler(req, res) : res.writeHead(503).end()))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  return {
    db,
    url,
    use(dir) {
      if (
        !['dist', 'dist-baseline', 'dist-profile', 'dist-baseline-profile'].includes(dir) ||
        !existsSync(resolve(dir, 'index.html'))
      )
        throw new Error('Run npm run build:all first.')
      handler = createApp(db, {
        edition: 9,
        production: false,
        trustProxy: 0,
        origins: [url],
        allowRegistration: true,
        staticDir: resolve(dir),
      })
    },
    async close() {
      await new Promise((r) => server.close(r))
      await db.close()
    },
  }
}
