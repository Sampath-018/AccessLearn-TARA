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
const folder = resolve(process.env.ACCESSLEARN_PRACTICE_DIR || resolve(homedir(), '.accesslearn-tara', 'classroom'))
const url = 'http://127.0.0.1:6810'
const staticDir = resolve('dist')
let db, app, closing
function openBrowser(){
  if(process.platform==='win32'&&process.argv.includes('--open'))spawn('explorer.exe',[url],{stdio:'ignore',detached:true}).on('error',()=>console.log('Open '+url+' in your browser.')).unref()
}
// Reserve the fixed loopback port before opening the single-user data store.
// A second launcher must never open the same files concurrently.
const server = createServer((req, res) => {
  // Keep a single canonical origin so cookies and local preferences survive reopening.
  // Still reject external Host headers (DNS rebinding) and non-GET aliases.
  if(req.headers.host==='localhost:6810'&&['GET','HEAD'].includes(req.method)&&req.url.startsWith('/'))return res.writeHead(308,{'Location':url+req.url,'Cache-Control':'no-store'}).end()
  if (req.headers.host !== '127.0.0.1:6810') return res.writeHead(403).end()
  if (!app)
    return res
      .writeHead(503, { 'Retry-After': '2','Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8' })
      .end('<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="3"><title>Starting AccessLearn</title><main><h1>AccessLearn is starting</h1><p>The page will retry automatically. Keep the demo terminal open.</p></main></html>')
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
    mode:'practice',
  })
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, async () => {
      await stop()
      process.exit(0)
    })
  console.log('AccessLearn-TARA is ready at ' + url)
  console.log('Local practice data stays in ' + folder + '. Use test accounts only.')
  console.log(
    'Press Ctrl+C to stop. To add a demo administrator, stop first and run npm.cmd run demo:admin.'
  )
  openBrowser()
} catch (error) {
  if(error.code==='EADDRINUSE'&&!process.argv.includes('--admin')&&process.argv.includes('--open')){
    // Reopening the launcher must reuse a healthy demo rather than touch its DB again.
    try{
      const r=await fetch(url+'/api/health',{signal:AbortSignal.timeout(3000),cache:'no-store'})
      const health=await r.json()
      if(r.ok&&health.ok&&health.edition===edition&&health.mode==='practice'){
        console.log('AccessLearn is already running at '+url+'. Reopening it.');openBrowser();process.exitCode=0;await stop();
      }else throw new Error('Port is not an AccessLearn demo')
    }catch{console.error('Port 6810 is busy. Keep the correct demo open or stop it before restarting.');process.exitCode=1;await stop()}
  }else{
  console.error(
    error.code === 'EADDRINUSE' ? 'Port 6810 is busy. Close the other demo window first.' : error.message
  )
  await stop()
  process.exitCode = 1
  }
}
