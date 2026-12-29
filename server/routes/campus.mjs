import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { uuid, userSchema } from '../validation.mjs'
import {
  requireAdmin,
  requireUser,
  requireEdition,
  hashPassword,
  HttpError,
  recordActivity,
} from '../security.mjs'
import { statuses } from '../../shared/attendance.mjs'
const day = z.string().date()
const heading = z.string().trim().min(1).max(100)
const revision = z.number().int().positive()
const unique = (ids) => new Set(ids).size === ids.length
function first(result, message = 'Record not found.') {
  if (!result.rows.length) throw new HttpError(404, message)
  return result.rows[0]
}
const rosterSql =
  "SELECT e.user_id FROM enrollments e JOIN users u ON u.id=e.user_id WHERE e.course_id=$1 AND u.role='student' AND u.active"
const dates = "to_char(s.held_on,'YYYY-MM-DD') AS day"
const classFields =
  's.id,s.course_id,coalesce(c.title,s.course_title) AS course,' +
  dates +
  ',s.title,s.revision,s.voided,s.updated_at'
const classSource = ' FROM class_sessions s LEFT JOIN courses c ON c.id=s.course_id '
const historySource = classSource + 'JOIN attendance_entries a ON a.class_id=s.id '
async function classUpdate(db, fn) {
  try {
    return await db.transaction(fn)
  } catch (e) {
    if (e.code === '23505')
      throw new HttpError(
        409,
        'A class with that name already exists for this date. Open its register or choose another name.'
      )
    throw e
  }
}
export function campusRouter(db, config) {
  const r = Router()
  r.use(requireEdition(9), requireAdmin)
  const audit = (tx, req, action, id, details = {}) =>
    recordActivity(tx, config.edition, req.user.id, action, id, details)
  r.get('/summary', async (req, res) => {
    const stats = first(
      await db.query(`SELECT
 (SELECT count(*)::int FROM users WHERE role='student' AND active) AS active,
 (SELECT count(*)::int FROM courses WHERE published) AS published,
 (SELECT count(*)::int FROM enrollments) AS enrollments,
 (SELECT count(*)::int FROM quizzes) AS tests,
 (SELECT count(*)::int FROM class_sessions WHERE NOT voided) AS sessions,
 (SELECT count(*)::int FROM quiz_attempts WHERE passed) AS passes,
 (SELECT count(*)::int FROM attendance_entries a JOIN class_sessions s ON s.id=a.class_id WHERE NOT s.voided AND a.status='unmarked') AS missing`)
    )
    const courses = (
      await db.query(`SELECT c.id,c.title,c.published,c.assigned_only,count(e.user_id)::int AS size,
 (SELECT count(*)::int FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=c.id) AS lessons,
 (SELECT count(*)::int FROM quizzes q JOIN modules m ON m.id=q.module_id WHERE m.course_id=c.id) AS tests
 FROM courses c LEFT JOIN enrollments e ON e.course_id=c.id GROUP BY c.id ORDER BY size DESC,c.title`)
    ).rows
    res.json({ ...stats, courses })
  })
  r.post('/students', async (req, res) => {
    const { name, email, password, courses } = userSchema
      .extend({ courses: z.array(uuid).refine(unique).default([]) })
      .parse(req.body)
    if (!password.trim()) throw new HttpError(400, 'Choose a non-blank initial password.')
    const id = randomUUID(),
      hash = await hashPassword(password)
    await db.transaction(async (tx) => {
      await tx.query(
        "INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,'student')",
        [id, name, email, hash]
      )
      if (courses.length)
        await tx.query('INSERT INTO enrollments(user_id,course_id) SELECT $1,unnest($2::uuid[])', [
          id,
          courses,
        ])
      await audit(tx, req, 'student.create', id, { courses })
    })
    res.status(201).json({ id })
  })
  r.put('/students/:id', async (req, res) => {
    const id = uuid.parse(req.params.id)
    const { name, email } = userSchema.pick({ name: true, email: true }).parse(req.body)
    await db.transaction(async (tx) => {
      const previous = first(
        await tx.query("SELECT email FROM users WHERE id=$1 AND role='student' FOR UPDATE", [id]),
        'Student not found.'
      )
      await tx.query('UPDATE users SET name=$2,email=$3 WHERE id=$1', [id, name, email])
      if (previous.email !== email) await tx.query('DELETE FROM sessions WHERE user_id=$1', [id])
      await audit(tx, req, 'student.update', id, { emailChanged: previous.email !== email })
    })
    res.json({ ok: true })
  })
  r.get('/roster/:course', async (req, res) => {
    const id = uuid.parse(req.params.course)
    const course = first(
      await db.query('SELECT id,title,published,assigned_only FROM courses WHERE id=$1', [id])
    )
    const students = (
      await db.query(
        `SELECT u.id,u.name,u.email,u.active,e.user_id IS NOT NULL AS enrolled,
 (SELECT count(*)::int FROM lesson_progress p JOIN lessons l ON l.id=p.lesson_id JOIN modules m ON m.id=l.module_id WHERE p.user_id=u.id AND m.course_id=$1) AS completed,
 (SELECT count(*)::int FROM quiz_attempts a WHERE a.user_id=u.id AND a.course_ref=$1) AS attempts
 FROM users u LEFT JOIN enrollments e ON u.id=e.user_id AND e.course_id=$1 WHERE u.role='student' ORDER BY u.name,u.email`,
        [id]
      )
    ).rows
    res.json({ course, students })
  })
  r.put('/roster/:course', async (req, res) => {
    const id = uuid.parse(req.params.course)
    const data = z
      .union([
        z.object({ assigned_only: z.boolean() }).strict(),
        z.object({ students: z.array(uuid).min(1).refine(unique), enroll: z.boolean() }).strict(),
      ])
      .parse(req.body)
    const changes = await db.transaction(async (tx) => {
      first(await tx.query('SELECT id FROM courses WHERE id=$1 FOR UPDATE', [id]), 'Course not found.')
      if ('assigned_only' in data) {
        await tx.query('UPDATE courses SET assigned_only=$2 WHERE id=$1', [id, data.assigned_only])
        await audit(tx, req, 'course.access', id, data)
        return 1
      }
      const students = (
        await tx.query(
          "SELECT id,active FROM users WHERE role='student' AND id=ANY($1::uuid[]) ORDER BY id FOR SHARE",
          [data.students]
        )
      ).rows
      if (students.length !== data.students.length || (data.enroll && students.some((x) => !x.active)))
        throw new HttpError(400, 'Select valid student accounts. Only active students can be added.')
      const updated = await tx.query(
        data.enroll
          ? 'INSERT INTO enrollments(course_id,user_id) SELECT $1,unnest($2::uuid[]) ON CONFLICT DO NOTHING RETURNING user_id'
          : 'DELETE FROM enrollments WHERE course_id=$1 AND user_id=ANY($2::uuid[]) RETURNING user_id',
        [id, data.students]
      )
      await audit(tx, req, data.enroll ? 'course.assign' : 'course.unassign', id, {
        students: updated.rows.map((x) => x.user_id),
      })
      return updated.rows.length
    })
    res.json({ changes })
  })
  r.get('/classes', async (req, res) => {
    const course = uuid.parse(req.query.course)
    const classes = (
      await db.query(
        'SELECT ' +
          classFields +
          ",count(a.student_id)::int AS size,count(a.student_id) FILTER(WHERE a.status='unmarked')::int AS missing" +
          historySource +
          'WHERE s.course_id=$1 AND NOT s.voided GROUP BY s.id,c.title ORDER BY s.held_on DESC,s.updated_at DESC',
        [course]
      )
    ).rows
    res.json({ classes })
  })
  r.post('/classes', async (req, res) => {
    const { course, title, date } = z
      .object({ course: uuid, title: heading, date: day })
      .strict()
      .parse(req.body)
    const id = randomUUID()
    await classUpdate(db, async (tx) => {
      const courseInfo = first(
        await tx.query('SELECT title FROM courses WHERE id=$1 FOR SHARE', [course]),
        'Course not found.'
      )
      await tx.query(
        'INSERT INTO class_sessions(id,course_id,course_title,held_on,title,recorded_by) VALUES($1,$2,$3,$4,$5,$6)',
        [id, course, courseInfo.title, date, title, req.user.id]
      )
      const rows = await tx.query(
        'INSERT INTO attendance_entries(student_id,class_id) SELECT roster.user_id,$2 FROM (' +
          rosterSql +
          ') roster RETURNING student_id',
        [course, id]
      )
      if (!rows.rows.length)
        throw new HttpError(
          400,
          'Assign at least one active student to this course before generating a register.'
        )
      await audit(tx, req, 'register.generate', id, { course, count: rows.rows.length })
    })
    res.status(201).json({ id })
  })
  r.get('/classes/:id', async (req, res) => {
    const id = uuid.parse(req.params.id)
    const session = first(
      await db.query('SELECT ' + classFields + classSource + 'WHERE s.id=$1 AND NOT s.voided', [id]),
      'Register not found.'
    )
    const entries = (
      await db.query(
        'SELECT a.student_id,u.name,u.email,a.status,a.note FROM attendance_entries a JOIN users u ON u.id=a.student_id WHERE a.class_id=$1 ORDER BY u.name,u.email',
        [id]
      )
    ).rows
    res.json({ session, entries })
  })
  r.put('/classes/:id', async (req, res) => {
    const id = uuid.parse(req.params.id)
    const data = z
      .union([
        z.object({ revision, action: z.enum(['refresh', 'void']) }).strict(),
        z
          .object({
            revision,
            title: heading,
            date: day,
            entries: z
              .array(
                z
                  .object({
                    student_id: uuid,
                    status: z.enum(Object.keys(statuses)),
                    note: z.string().trim().max(240).default(''),
                  })
                  .strict()
              )
              .min(1),
          })
          .strict(),
      ])
      .parse(req.body)
    const updated = await classUpdate(db, async (tx) => {
      const session = first(
        await tx.query('SELECT * FROM class_sessions WHERE id=$1 AND NOT voided FOR UPDATE', [id]),
        'Register not found.'
      )
      if (data.revision !== session.revision)
        throw new HttpError(
          409,
          'The register changed in another tab. Reload it before making more changes.'
        )
      let changed = 0
      if (data.action === 'refresh') {
        changed = (
          await tx.query(
            'INSERT INTO attendance_entries(student_id,class_id) SELECT roster.user_id,$2 FROM (' +
              rosterSql +
              ') roster ON CONFLICT DO NOTHING RETURNING student_id',
            [session.course_id, id]
          )
        ).rows.length
      } else if (!data.action) {
        if (!unique(data.entries.map((x) => x.student_id)))
          throw new HttpError(400, 'Each student must appear once.')
        const count = first(
          await tx.query('SELECT count(*)::int AS n FROM attendance_entries WHERE class_id=$1', [id])
        ).n
        if (count !== data.entries.length)
          throw new HttpError(400, 'The submitted list does not match this class.')
        changed = (
          await tx.query(
            `UPDATE attendance_entries a SET status=x.status,note=x.note FROM jsonb_to_recordset($2::jsonb) x(student_id uuid,status text,note text)
    WHERE a.class_id=$1 AND a.student_id=x.student_id RETURNING a.student_id`,
            [id, JSON.stringify(data.entries)]
          )
        ).rows.length
        if (changed !== count)
          throw new HttpError(400, 'One or more students do not belong to this register.')
      }
      const result = first(
        await tx.query(
          'UPDATE class_sessions SET revision=revision+1,updated_at=now(),recorded_by=$2,title=coalesce($3,title),held_on=coalesce($4::date,held_on),voided=$5 WHERE id=$1 RETURNING revision',
          [id, req.user.id, data.title ?? null, data.date ?? null, data.action === 'void']
        )
      )
      await audit(tx, req, 'register.' + (data.action || 'save'), id, {
        revision: result.revision,
        changed,
      })
      return { ...result, changed }
    })
    res.json(updated)
  })
  r.get('/reports', async (req, res) => {
    const { course, student, from, to } = z
      .object({
        course: uuid.optional(),
        student: uuid.optional(),
        from: day.optional(),
        to: day.optional(),
      })
      .strict()
      .parse(req.query)
    if (from && to && from > to)
      throw new HttpError(400, 'The start date must come before the end date.')
    const params = [course || null, student || null, from || null, to || null]
    const attendance = (
      await db.query(
        'SELECT ' +
          classFields +
          ',a.student_id,a.status,a.note,u.name,u.email' +
          historySource +
          `JOIN users u ON u.id=a.student_id WHERE NOT s.voided AND ($1::uuid IS NULL OR s.course_id=$1) AND ($2::uuid IS NULL OR a.student_id=$2) AND ($3::date IS NULL OR s.held_on>=$3) AND ($4::date IS NULL OR s.held_on<=$4) ORDER BY s.held_on DESC,s.title,u.name`,
        params
      )
    ).rows
    const attempts = (
      await db.query(
        `SELECT a.id,a.user_id AS student_id,u.name,u.email,c.title AS course,a.quiz_title,a.created_at,a.percentage,a.total,a.score,a.passed,a.answers FROM quiz_attempts a JOIN users u ON u.id=a.user_id LEFT JOIN courses c ON c.id=a.course_ref
   WHERE ($1::uuid IS NULL OR a.course_ref=$1) AND ($2::uuid IS NULL OR a.user_id=$2) AND ($3::date IS NULL OR (a.created_at AT TIME ZONE 'UTC')::date>=$3) AND ($4::date IS NULL OR (a.created_at AT TIME ZONE 'UTC')::date<=$4) ORDER BY a.created_at DESC`,
        params
      )
    ).rows
    res.json({ attendance, attempts })
  })
  r.delete('/content/:type/:id', async (req, res) => {
    const type = z.enum(['modules', 'lessons', 'quizzes']).parse(req.params.type),
      id = uuid.parse(req.params.id)
    const { confirmTitle } = z.object({ confirmTitle: z.string() }).strict().parse(req.body)
    await db.transaction(async (tx) => {
      const item = first(await tx.query('SELECT title FROM ' + type + ' WHERE id=$1 FOR UPDATE', [id]))
      if (item.title !== confirmTitle)
        throw new HttpError(409, 'Check the current title and confirm removal again.')
      await tx.query('DELETE FROM ' + type + ' WHERE id=$1', [id])
      await audit(tx, req, 'content.remove', id, { type, title: item.title })
    })
    res.json({ ok: true })
  })
  return r
}
export function myAttendance(db) {
  const r = Router()
  r.get('/', requireUser, requireEdition(9), async (req, res) => {
    if (req.user.role !== 'student') throw new HttpError(403, 'A student account is required.')
    const attendance = (
      await db.query(
        'SELECT ' +
          classFields +
          ',a.status,a.note' +
          historySource +
          "WHERE a.student_id=$1 AND NOT s.voided AND a.status<>'unmarked' ORDER BY s.held_on DESC,s.title",
        [req.user.id]
      )
    ).rows
    res.json({ attendance })
  })
  return r
}
