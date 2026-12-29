import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { requireAdmin, requireEdition, HttpError, recordActivity } from '../security.mjs'
import { uuid, courseSchema, moduleSchema, lessonSchema, quizSchema } from '../validation.mjs'
import { listCourses, courseDetail, getQuiz } from '../catalog.mjs'
export function adminRouter(db, config) {
  const r = Router()
  r.use(requireAdmin)
  r.get('/overview', async (req, res) => {
    const students = Number(
      (await db.query("SELECT count(*) FROM users WHERE role='student'")).rows[0].count
    )
    if (config.edition < 4) return res.json({ students, courses: 0, lessons: 0, attempts: 0 })
    const counts = {}
    for (const table of ['courses', 'lessons', 'quiz_attempts'])
      counts[table] = Number((await db.query('SELECT count(*) FROM ' + table)).rows[0].count)
    res.json({
      students,
      courses: counts.courses,
      lessons: counts.lessons,
      attempts: counts.quiz_attempts,
    })
  })
  r.use(requireEdition(6))
  r.get('/students', async (req, res) => {
    const students = (
      await db.query(
        "SELECT u.id,u.name,u.email,u.active,u.created_at,(SELECT count(*)::int FROM enrollments e WHERE e.user_id=u.id) AS enrollments,(SELECT count(*)::int FROM lesson_progress p WHERE p.user_id=u.id) AS completed,(SELECT count(*)::int FROM quiz_attempts a WHERE a.user_id=u.id) AS attempts FROM users u WHERE role='student' ORDER BY created_at DESC"
      )
    ).rows
    res.json({ students })
  })
  r.patch('/students/:id', async (req, res) => {
    const id = uuid.parse(req.params.id),
      { active } = z.object({ active: z.boolean() }).strict().parse(req.body)
    await db.transaction(async (tx) => {
      const result = await tx.query(
        "UPDATE users SET active=$1 WHERE id=$2 AND role='student' RETURNING id",
        [active, id]
      )
      if (!result.rows.length) throw new HttpError(404, 'Student not found.')
      if (!active) await tx.query('DELETE FROM sessions WHERE user_id=$1', [id])
      await recordActivity(tx, config.edition, req.user.id, 'student.status', id, { active })
    })
    res.json({ ok: true })
  })
  r.get('/courses', async (req, res) => res.json({ courses: await listCourses(db, true) }))
  r.get('/courses/:id', async (req, res) =>
    res.json({ course: await courseDetail(db, uuid.parse(req.params.id), true) })
  )
  r.get('/lessons/:id', async (req, res) => {
    const lesson = (await db.query('SELECT * FROM lessons WHERE id=$1', [uuid.parse(req.params.id)]))
      .rows[0]
    if (!lesson) throw new HttpError(404, 'Lesson not found.')
    res.json({ lesson })
  })
  r.get('/quizzes/:id', async (req, res) =>
    res.json({ quiz: await getQuiz(db, uuid.parse(req.params.id), true) })
  )
  r.post('/courses', async (req, res) => {
    const data = (
        config.edition >= 9
          ? courseSchema.extend({ assigned_only: z.boolean().default(false) })
          : courseSchema
      ).parse(req.body),
      id = randomUUID()
    await db.transaction(async (tx) => {
      await tx.query(
        'INSERT INTO courses(id,title,description,level,published) VALUES($1,$2,$3,$4,$5)',
        [id, data.title, data.description, data.level, data.published]
      )
      if (data.assigned_only) await tx.query('UPDATE courses SET assigned_only=true WHERE id=$1', [id])
      await recordActivity(tx, config.edition, req.user.id, 'course.create', id, {
        assignedOnly: !!data.assigned_only,
      })
    })
    res.status(201).json({ id })
  })
  r.put('/courses/:id', async (req, res) => {
    const id = uuid.parse(req.params.id),
      data = courseSchema.parse(req.body)
    await db.transaction(async (tx) => {
      const result = await tx.query(
        'UPDATE courses SET title=$1,description=$2,level=$3,published=$4 WHERE id=$5 RETURNING id',
        [data.title, data.description, data.level, data.published, id]
      )
      if (!result.rows.length) throw new HttpError(404, 'Course not found.')
      await recordActivity(tx, config.edition, req.user.id, 'course.update', id, {
        published: data.published,
      })
    })
    res.json({ ok: true })
  })
  r.post('/courses/:id/modules', async (req, res) => {
    const courseId = uuid.parse(req.params.id),
      data = moduleSchema.parse(req.body),
      id = randomUUID()
    await db.transaction(async (tx) => {
      await tx.query('INSERT INTO modules(id,course_id,title,position) VALUES($1,$2,$3,$4)', [
        id,
        courseId,
        data.title,
        data.position,
      ])
      await recordActivity(tx, config.edition, req.user.id, 'module.create', id)
    })
    res.status(201).json({ id })
  })
  r.put('/modules/:id', async (req, res) => {
    const id = uuid.parse(req.params.id),
      data = moduleSchema.parse(req.body)
    await db.transaction(async (tx) => {
      const result = await tx.query('UPDATE modules SET title=$1,position=$2 WHERE id=$3 RETURNING id', [
        data.title,
        data.position,
        id,
      ])
      if (!result.rows.length) throw new HttpError(404, 'Module not found.')
      await recordActivity(tx, config.edition, req.user.id, 'module.update', id)
    })
    res.json({ ok: true })
  })
  r.post('/modules/:id/lessons', async (req, res) => {
    const moduleId = uuid.parse(req.params.id),
      data = lessonSchema.parse(req.body),
      id = randomUUID()
    await db.transaction(async (tx) => {
      await tx.query(
        'INSERT INTO lessons(id,module_id,title,content,transcript,video_url,captions_url,position) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        [
          id,
          moduleId,
          data.title,
          data.content,
          data.transcript,
          data.video_url,
          data.captions_url,
          data.position,
        ]
      )
      await recordActivity(tx, config.edition, req.user.id, 'lesson.create', id)
    })
    res.status(201).json({ id })
  })
  r.put('/lessons/:id', async (req, res) => {
    const id = uuid.parse(req.params.id),
      d = lessonSchema.parse(req.body)
    await db.transaction(async (tx) => {
      const result = await tx.query(
        'UPDATE lessons SET title=$1,content=$2,transcript=$3,video_url=$4,captions_url=$5,position=$6 WHERE id=$7 RETURNING id',
        [d.title, d.content, d.transcript, d.video_url, d.captions_url, d.position, id]
      )
      if (!result.rows.length) throw new HttpError(404, 'Lesson not found.')
      await recordActivity(tx, config.edition, req.user.id, 'lesson.update', id)
    })
    res.json({ ok: true })
  })
  r.put('/modules/:id/quiz', async (req, res) => {
    const moduleId = uuid.parse(req.params.id),
      data = quizSchema.parse(req.body)
    const id = await db.transaction(async (tx) => {
      let existing = (await tx.query('SELECT id FROM quizzes WHERE module_id=$1 FOR UPDATE', [moduleId]))
        .rows[0]
      const quizId = existing?.id || randomUUID()
      if (existing) {
        await tx.query('UPDATE quizzes SET title=$1,pass_percent=$2 WHERE id=$3', [
          data.title,
          data.pass_percent,
          quizId,
        ])
        await tx.query('DELETE FROM quiz_questions WHERE quiz_id=$1', [quizId])
      } else
        await tx.query('INSERT INTO quizzes(id,module_id,title,pass_percent) VALUES($1,$2,$3,$4)', [
          quizId,
          moduleId,
          data.title,
          data.pass_percent,
        ])
      for (const [i, q] of data.questions.entries()) {
        const qid = randomUUID()
        await tx.query('INSERT INTO quiz_questions(id,quiz_id,prompt,position) VALUES($1,$2,$3,$4)', [
          qid,
          quizId,
          q.prompt,
          i + 1,
        ])
        for (const [j, o] of q.options.entries())
          await tx.query(
            'INSERT INTO quiz_options(id,question_id,text,is_correct,position) VALUES($1,$2,$3,$4,$5)',
            [randomUUID(), qid, o.text, o.is_correct, j + 1]
          )
      }
      await recordActivity(tx, config.edition, req.user.id, 'quiz.save', quizId)
      return quizId
    })
    res.json({ id })
  })
  // The UI uses unpublish. Deletion is an explicit, separately confirmed API action.
  r.delete('/courses/:id', async (req, res) => {
    const id = uuid.parse(req.params.id)
    const { confirmTitle } = z.object({ confirmTitle: z.string() }).strict().parse(req.body)
    await db.transaction(async (tx) => {
      const c = (await tx.query('SELECT title FROM courses WHERE id=$1 FOR UPDATE', [id])).rows[0]
      if (!c) throw new HttpError(404, 'Course not found.')
      if (confirmTitle !== c.title)
        throw new HttpError(400, 'Type the complete course title to confirm deletion.')
      await recordActivity(tx, config.edition, req.user.id, 'course.delete', id, { title: c.title })
      await tx.query('DELETE FROM courses WHERE id=$1', [id])
    })
    res.json({ ok: true })
  })
  r.get('/activity', async (req, res) => {
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(100000)
      .parse(req.query.offset || 0)
    const activity = (
      await db.query(
        'SELECT h.*,u.name AS actor FROM audit_history h LEFT JOIN users u ON u.id=h.actor_id ORDER BY h.created_at DESC,h.id DESC LIMIT 50 OFFSET $1',
        [offset]
      )
    ).rows
    res.json({ activity, hasMore: activity.length === 50 })
  })
  return r
}
