import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { randomUUID } from 'node:crypto'
import { hashPassword } from '../server/security.mjs'
import { userSchema } from '../server/validation.mjs'

export async function createAdministrator(db) {
  if (!process.stdin.isTTY) throw new Error('Use an interactive terminal to enter your credentials.')
  let muted = false
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) process.stdout.write(chunk, encoding)
      callback()
    },
  })
  const rl = createInterface({ input: process.stdin, output, terminal: true })
  try {
    const name = await rl.question('Administrator full name: ')
    const email = await rl.question('Administrator email: ')
    process.stdout.write('New administrator password (12+ characters, input hidden): ')
    muted = true
    const password = await rl.question('')
    muted = false
    process.stdout.write('\n')
    const data = userSchema.parse({ name, email, password })
    const existing = await db.query('SELECT id FROM users WHERE email=$1', [data.email])
    if (existing.rows.length)
      throw new Error('That email already exists. Use a different administrator email.')
    await db.query("INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,'admin')", [
      randomUUID(),
      data.name,
      data.email,
      await hashPassword(data.password),
    ])
    console.log('Administrator created. Sign in with the email and password you chose.')
  } finally {
    muted = false
    rl.close()
  }
}
