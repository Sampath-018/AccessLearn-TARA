import { PGlite } from '@electric-sql/pglite'
import { migrate } from './migrations.mjs'
import { seedCourses, upgradeProgrammingLessons } from './seed.mjs'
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
    // Seed the new catalogue once, preserving intentional teacher edits on restart.
    await db.query('CREATE TABLE IF NOT EXISTS practice_setup (step text PRIMARY KEY)')
    if (!(await db.query("SELECT 1 FROM practice_setup WHERE step='programming-catalogue-v1'")).rows.length) {
      await seedCourses(db, edition)
      await db.query("INSERT INTO practice_setup VALUES ('programming-catalogue-v1')")
    }
    if (!(await db.query("SELECT 1 FROM practice_setup WHERE step='programming-lessons-v2'")).rows.length) {
      await upgradeProgrammingLessons(db, edition)
      await db.query("INSERT INTO practice_setup VALUES ('programming-lessons-v2')")
    }
    await assertDatabaseReady(db, edition)
    return { ...db, close: () => engine.close() }
  } catch (error) {
    await engine.close().catch(() => {})
    throw error
  }
}
