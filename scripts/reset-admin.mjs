// AccessLearn 681 • local demo owner recovery.
// From the extracted AccessLearn Campus folder run npm.cmd run demo:reset.
// The local operating-system account is the owner of the practice database.
// No HTTP reset route, network database configuration or password arguments.
import 'dotenv/config'
import { once } from 'node:events'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { pathToFileURL } from 'node:url'

class Stop extends Error {}
function check(ok, message) {
  if (!ok) throw new Stop(message)
}

async function reset() {
  check(
    process.stdin.isTTY && process.stdout.isTTY && process.argv.length === 2,
    'Run this file in Command Prompt without arguments. Enter passwords only when prompted.'
  )
  const root = resolve('package.json')
  const hint = 'Open Command Prompt in the extracted AccessLearn Campus folder and try again.'
  check(existsSync(root), hint)
  const pkg = JSON.parse(readFileSync(root, 'utf8'))
  check(
    pkg.name === 'accesslearn-project-681' &&
      pkg.scripts?.demo === 'node scripts/demo.mjs' &&
      existsSync('server/practice.mjs'),
    hint
  )
  const folder = resolve(process.env.ACCESSLEARN_PRACTICE_DIR || resolve(homedir(), '.accesslearn-tara', 'classroom'))
  check(
    existsSync(resolve(folder, 'PG_VERSION')) && existsSync(resolve(folder, 'global', 'pg_control')),
    'No existing AccessLearn demo database found in this user profile. Check the Windows account and demo mode.'
  )
  check(
    existsSync('node_modules/@electric-sql/pglite/package.json'),
    'Demo dependencies are missing. Run npm.cmd ci --include=dev in the extracted Campus folder first.'
  )
  const { PGlite } = createRequire(root)('@electric-sql/pglite')
  const load = (name) => import(pathToFileURL(resolve('server', name + '.mjs')).href)
  const { hashPassword, recordActivity } = await load('security')
  const { userSchema } = await load('validation')
  const { assertDatabaseReady } = await load('readiness')
  const { databaseAdapter } = await load('practice')

  // The demo itself takes this same exclusive loopback port before opening PGlite.
  const lock = createServer((socket) => socket.destroy())
  let database,
    terminal,
    muted = false
  try {
    lock.listen({ host: '127.0.0.1', port: 6810, exclusive: true })
    await once(lock, 'listening')
    console.log('AccessLearn 681  |  Local demo administrator')
    database = new PGlite(folder)
    await database.waitReady
    const db = databaseAdapter(database)
    // Both the 8.1 and Studio editions have all the tables required for recovery.
    // The demo launcher applies any missing migrations on the next start.
    await assertDatabaseReady(db, 7)
    check(
      (await db.query("SELECT 1 FROM practice_setup WHERE step='samples'")).rows.length === 1,
      'This is not the expected practice database. No account changed.'
    )
    const output = new Writable({
      write(chunk, encoding, done) {
        if (!muted) process.stdout.write(chunk, encoding)
        done()
      },
    })
    terminal = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 })
    const controller = new AbortController()
    terminal.on('SIGINT', () => controller.abort())
    const ask = (text) => terminal.question(text, { signal: controller.signal })
    const secret = async (text) => {
      muted = true
      process.stdout.write(text)
      try {
        return await ask('')
      } finally {
        muted = false
        process.stdout.write('\n')
      }
    }
    const address = userSchema.shape.email.safeParse(await ask('Existing admin email: '))
    check(address.success, 'Enter a valid email address. No account changed.')
    const target = (
      await db.query("SELECT id FROM users WHERE email=$1 AND role='admin' AND active=true", [
        address.data,
      ])
    ).rows[0]
    check(
      target,
      'No active demo administrator matches that email. Check the address and use the same Windows account.'
    )
    console.log('This changes your demo password and signs this admin out of all current sessions.')
    const password = await secret('New password (12 to 128 characters, hidden): ')
    check(
      userSchema.shape.password.safeParse(password).success && password.trim().length > 0,
      'Choose a password with 12 to 128 characters. No account changed.'
    )
    check(
      password === (await secret('Repeat new password (hidden): ')),
      'The entries did not match. No account changed.'
    )
    terminal.close()
    const hash = await hashPassword(password)
    await db.transaction(async (tx) => {
      const result = await tx.query(
        "UPDATE users SET password_hash=$1 WHERE id=$2 AND email=$3 AND role='admin' AND active=true RETURNING id",
        [hash, target.id, address.data]
      )
      check(result.rows.length === 1, 'The account changed. No password was reset.')
      await tx.query('DELETE FROM sessions WHERE user_id=$1', [target.id])
      await recordActivity(tx, 8, null, 'admin.password_reset.local', target.id, {
        method: 'local-owner',
      })
    })
  } finally {
    terminal?.close()
    try {
      if (database) await database.close()
    } finally {
      if (lock.listening) await new Promise((done) => lock.close(done))
    }
  }
  console.log(
    'Password reset complete. Start the demo with npm.cmd run demo and sign in with your new password.'
  )
}

try {
  await reset()
} catch (error) {
  process.exitCode = 1
  if (error.code === 'EADDRINUSE')
    console.error('Stop the running demo with Ctrl+C, then try again. Port 6810 is busy.')
  else if (error instanceof Stop) console.error(error.message)
  else if (error.name === 'AbortError') console.error('Cancelled. No password changed.')
  else
    console.error(
      'Could not confirm the reset. Check that you are using the extracted AccessLearn Campus folder. Keep your data and passwords private.'
    )
}
