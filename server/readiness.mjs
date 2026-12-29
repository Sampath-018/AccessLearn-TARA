import { migrationFiles } from './migrations.mjs'
import { DatabaseSetupError } from './database-errors.mjs'

// Read-only checks catch skipped upgrades and damaged schema before HTTP starts.
export async function assertDatabaseReady(db, edition) {
  if (edition < 3) return
  await db.query('SELECT 1')
  const history = (await db.query("SELECT to_regclass('schema_migrations') AS table_name")).rows[0]
  if (!history.table_name)
    throw new DatabaseSetupError(
      'DATABASE_SCHEMA_MISSING',
      'The database is connected, but this project has not been initialized. Run npm.cmd run db:prepare from this extracted version folder.'
    )
  const applied = (await db.query('SELECT version,checksum FROM schema_migrations ORDER BY version'))
    .rows
  const files = await migrationFiles(edition)
  const missing = files.filter((m) => !applied.some((a) => a.version === m.version))
  if (missing.length)
    throw new DatabaseSetupError(
      'DATABASE_UPGRADE_REQUIRED',
      'This version needs database migrations: ' +
        missing.map((m) => m.file).join(', ') +
        '. Back up the existing database, then run npm.cmd run db:prepare from this version folder.'
    )
  for (const m of files)
    if (applied.find((a) => a.version === m.version).checksum !== m.checksum)
      throw new DatabaseSetupError(
        'DATABASE_MIGRATION_CHANGED',
        'Applied migration ' +
          m.file +
          ' differs from this source. Restore the matching original migration file; do not edit schema_migrations or delete the database.'
      )
  if (edition >= 9) {
    try {
      await db.query('SELECT assigned_only FROM courses LIMIT 0')
      await db.query('SELECT course_ref FROM quiz_attempts LIMIT 0')
      await db.query('SELECT held_on FROM class_sessions LIMIT 0')
    } catch (e) {
      if (['42P01', '42703'].includes(e.code))
        throw new DatabaseSetupError(
          'DATABASE_SCHEMA_DAMAGED',
          'The Campus schema does not match its migration. Keep your data and restore a matching backup.'
        )
      throw e
    }
  }
  // The checked names come from the packaged migrations, never from user input.
  for (const { sql } of files)
    for (const match of sql.matchAll(/CREATE TABLE\s+(\w+)\s*\(([\s\S]*?)\);/g)) {
      const table = match[1]
      const columns = [
        ...match[2].matchAll(
          /(?:^|,)\s*(\w+)\s+(?:uuid|varchar|text|boolean|timestamptz|integer|numeric|jsonb|bigserial)\b/g
        ),
      ].map((m) => m[1])
      try {
        await db.query('SELECT ' + columns.join(',') + ' FROM ' + table + ' LIMIT 0')
      } catch (error) {
        if (['42P01', '42703'].includes(error.code))
          throw new DatabaseSetupError(
            'DATABASE_SCHEMA_DAMAGED',
            'Migration history exists, but ' +
              table +
              ' does not match the required schema. Keep your data and use a matching backup/source, or ask for help with this error code. Rerunning completed migrations will not rebuild a deleted table.'
          )
        throw error
      }
    }
}

export async function databaseSummary(db, edition) {
  const counts = {
    admins: Number(
      (await db.query("SELECT count(*) FROM users WHERE role='admin' AND active=true")).rows[0].count
    ),
  }
  if (edition >= 4)
    counts.courses = Number((await db.query('SELECT count(*) FROM courses')).rows[0].count)
  return counts
}
