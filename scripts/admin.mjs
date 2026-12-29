import { connectDatabase } from '../server/db.mjs'
import { edition } from '../server/config.mjs'
import { assertDatabaseReady } from '../server/readiness.mjs'
import { reportDatabaseError } from '../server/database-errors.mjs'
import { createAdministrator } from './admin-prompt.mjs'
let db
try {
  db = connectDatabase()
  await assertDatabaseReady(db, edition)
  await createAdministrator(db)
} catch (error) {
  if (error.code) reportDatabaseError(error, 'Administrator creation failed')
  else console.error('Administrator creation failed:', error.message)
  process.exitCode = 1
} finally {
  await db?.close()
}
