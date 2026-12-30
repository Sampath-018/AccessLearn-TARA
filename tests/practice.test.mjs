import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { openPracticeDatabase } from '../server/practice.mjs'
import { learningSummary } from '../server/catalog.mjs'
import { sampleCourses } from '../shared/content.mjs'

test('practice restart keeps enrolled lessons, edits and intentional course removals', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'accesslearn test '))
  const id = randomUUID(),
    course = sampleCourses[0],
    first = course.modules[0].lessons[0]
  let db
  try {
    db = await openPracticeDatabase(folder)
    await db.query(
      "INSERT INTO users(id,name,email,password_hash) VALUES($1,'Practice','test@example.invalid','unused')",
      [id]
    )
    await db.query('INSERT INTO enrollments(user_id,course_id) VALUES($1,$2)', [id, course.id])
    await db.query('INSERT INTO lesson_progress(user_id,lesson_id) VALUES($1,$2)', [id, first.id])
    await db.query("UPDATE courses SET title='Edited title' WHERE id=$1", [course.id])
    await db.query('DELETE FROM courses WHERE id=$1', [sampleCourses[1].id])
    await db.close()
    db = null
    db = await openPracticeDatabase(folder)
    const data = await learningSummary(db, id)
    assert.deepEqual(data.completed, [first.id])
    assert.equal(data.courses[0].title, 'Edited title')
    assert.equal(data.courses[0].lessons.find((l) => !l.completed).id, course.modules[0].lessons[1].id)
    assert.equal((await db.query('SELECT * FROM courses')).rows.length, 3)
  } finally {
    await db?.close()
    await rm(folder, { recursive: true, force: true })
  }
})
