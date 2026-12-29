import { PGlite } from '@electric-sql/pglite'
import { migrate } from './migrations.mjs'
import { seedCourses } from './seed.mjs'
import { assertDatabaseReady } from './readiness.mjs'

// PGlite executes a SQL migration as one script. All ordinary queries keep their
// positional parameters. Transactions share the same contract as server/db.mjs.
export function databaseAdapter(engine) {
  return {
    query: async (sql, params = []) => {
      if (!params.length && sql.split(';').filter((part) => part.trim()).length > 1) {
        return (await engine.exec(sql)).at(-1)
      }
      return engine.query(sql, params)
    },
    transaction: (fn) => engine.transaction((tx) => fn(databaseAdapter(tx))),
  }
}

export async function openPracticeDatabase(folder, edition = 9) {
  const engine = new PGlite(folder)
  const db = databaseAdapter(engine)
  try {
    await engine.waitReady
    await migrate(db, edition, () => {})
    // Seed once. A teacher may intentionally retire the sample courses later.
    await db.query('CREATE TABLE IF NOT EXISTS practice_setup (step text PRIMARY KEY)')
    if (!(await db.query("SELECT 1 FROM practice_setup WHERE step='samples'")).rows.length) {
      await seedCourses(db, edition)
      await db.query("INSERT INTO practice_setup VALUES ('samples')")
    }
    await assertDatabaseReady(db, edition)
    return { ...db, close: () => engine.close() }
  } catch (error) {
    await engine.close().catch(() => {})
    throw error
  }
}
