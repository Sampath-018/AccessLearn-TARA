import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createApp } from '../server/app.mjs'
import { migrate } from '../server/migrations.mjs'
import { seedCourses } from '../server/seed.mjs'
import { hashPassword, verifyPassword } from '../server/security.mjs'
import { sampleCourses, defaultPreferences } from '../shared/content.mjs'
import { compareRuns, runsCsv } from '../shared/research.mjs'
import { normalizeRun } from '../server/routes/research.mjs'
let pg, db, server, base, student, other, admin, attempt
const origin = 'http://localhost:5173'
const password = 'Test-only-password-681!'
const wrap = (engine) => ({
  query: async (sql, params = []) => {
    if (!params.length && sql.split(';').filter((x) => x.trim()).length > 1) {
      const results = await engine.exec(sql)
      return results.at(-1)
    }
    return engine.query(sql, params)
  },
  transaction: (fn) => engine.transaction((tx) => fn(wrap(tx))),
})
async function req(path, { method = 'GET', body, cookie, requestOrigin = origin, header = true } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(header ? { 'X-AccessLearn': '1' } : {}),
      ...(requestOrigin ? { Origin: requestOrigin } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const type = response.headers.get('content-type') || ''
  return {
    status: response.status,
    data: type.includes('json') ? await response.json() : await response.text(),
    cookie: response.headers.get('set-cookie')?.split(';')[0],
    headers: response.headers,
  }
}
before(async () => {
  pg = new PGlite()
  db = wrap(pg)
  // Exercise incremental migrations before starting the Final Version API.
  await migrate(db, 3, () => {})
  const adminId = randomUUID()
  await db.query(
    "INSERT INTO users(id,name,email,password_hash,role) VALUES($1,'Test Admin','admin@test.invalid',$2,'admin')",
    [adminId, await hashPassword(password)]
  )
  for (const version of [4, 5, 6, 7, 8, 9]) await migrate(db, version, () => {})
  await seedCourses(db, 9)
  server = createApp(db, {
    edition: 9,
    production: false,
    origins: [origin],
    allowRegistration: true,
    trustProxy: 0,
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})
after(async () => {
  if (server) await new Promise((r) => server.close(r))
  if (pg) await pg.close()
})
test('password hashes are salted and verification rejects wrong passwords', async () => {
  const a = await hashPassword(password),
    b = await hashPassword(password)
  assert.notEqual(a, b)
  assert.equal(await verifyPassword(password, a), true)
  assert.equal(await verifyPassword('wrong', a), false)
})
test('migration reruns and sample seeding preserve existing records', async () => {
  await migrate(db, 9, () => {})
  assert.equal(await seedCourses(db, 9), 0)
  assert.equal(Number((await db.query('SELECT count(*) FROM courses')).rows[0].count), 4)
  assert.equal(Number((await db.query('SELECT count(*) FROM schema_migrations')).rows[0].count), 8)
})
test('health and public catalogue return data without secret answers', async () => {
  assert.equal((await req('/api/health')).status, 200)
  const r = await req('/api/courses/' + sampleCourses[0].id)
  assert.equal(r.status, 200)
  assert.equal(r.data.course.modules.length, 3)
  assert.equal(JSON.stringify(r.data).includes('is_correct'), false)
  assert.equal(JSON.stringify(r.data).includes('"content"'), false)
})
test('cross-origin, missing-header and self-admin registration are rejected', async () => {
  assert.equal(
    (
      await req('/api/auth/register', {
        method: 'POST',
        body: {},
        requestOrigin: 'https://evil.invalid',
      })
    ).status,
    403
  )
  assert.equal(
    (await req('/api/auth/register', { method: 'POST', body: {}, header: false })).status,
    403
  )
  assert.equal(
    (
      await req('/api/auth/register', {
        method: 'POST',
        body: { name: 'Bad Admin', email: 'bad@test.invalid', password, role: 'admin' },
      })
    ).status,
    400
  )
})
test('registration creates students and secure server sessions', async () => {
  const r = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'Test Student', email: 'student@test.invalid', password },
  })
  assert.equal(r.status, 200)
  assert.equal(r.data.user.role, 'student')
  assert.ok(r.cookie)
  student = r.cookie
  assert.match(r.headers.get('set-cookie'), /HttpOnly/)
  assert.match(r.headers.get('set-cookie'), /SameSite=Lax/)
  const otherResult = await req('/api/auth/register', {
    method: 'POST',
    body: { name: 'Other Student', email: 'other@test.invalid', password },
  })
  other = otherResult.cookie
  const a = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@test.invalid', password },
  })
  assert.equal(a.status, 200)
  admin = a.cookie
})
test('studio preview has an isolated document policy and project endpoints require login', async () => {
  const frame = await req('/api/studio-preview')
  assert.equal(frame.status, 200)
  const policy = frame.headers.get('content-security-policy')
  assert.match(policy, /sandbox allow-scripts/)
  assert.match(policy, /default-src 'none'/)
  assert.doesNotMatch(policy, /allow-same-origin/)
  assert.equal((await req('/api/studio')).status, 401)
})
test('projects are private to their author and stale saves and deletes fail safely', async () => {
  const body = {
    title: 'My counter',
    files: [
      { name: 'index.html', content: '<h1>Example</h1>' },
      { name: 'app.js', content: 'console.log(1)' },
    ],
  }
  const made = await req('/api/studio', { cookie: student, method: 'POST', body })
  assert.equal(made.status, 201)
  const path = '/api/studio/' + made.data.id
  assert.deepEqual((await req(path, { cookie: student })).data.files, body.files)
  assert.equal((await req('/api/studio', { cookie: other })).data.projects.length, 0)
  for (const cookie of [admin, other]) {
    assert.equal((await req(path, { cookie })).status, 404)
    assert.equal(
      (await req(path, { cookie, method: 'PUT', body: { ...body, revision: 1 } })).status,
      404
    )
    assert.equal((await req(path, { cookie, method: 'DELETE', body: { revision: 1 } })).status, 404)
  }
  const updated = { cookie: student, method: 'PUT', body: { ...body, title: 'New title', revision: 1 } }
  assert.equal((await req(path, updated)).data.revision, 2)
  assert.equal((await req(path, updated)).status, 409)
  assert.equal(
    (await req(path, { cookie: student, method: 'DELETE', body: { revision: 1 } })).status,
    409
  )
  assert.equal(
    (await req(path, { cookie: student, method: 'DELETE', body: { revision: 2 } })).status,
    200
  )
  assert.equal((await req(path, { cookie: student })).status, 404)
})
test('studio rejects invalid paths, duplicates, oversized projects and missing entry pages', async () => {
  const entry = { name: 'index.html', content: 'Example' }
  for (const files of [
    [{ name: 'other.html', content: '' }],
    [{ ...entry, content: 'x'.repeat(262145) }],
    ...['../file.js', 'CON.js', 'Index.HTML', 'node.exe', 'data/name.txt'].map((name) => [
      entry,
      { name, content: '' },
    ]),
  ]) {
    assert.equal(
      (await req('/api/studio', { cookie: student, method: 'POST', body: { title: 'Invalid', files } }))
        .status,
      400
    )
  }
})
test('research downloads and reference imports stay restricted to administrators', async () => {
  assert.equal((await req('/api/research/bundles')).status, 401)
  assert.equal((await req('/api/research/bundles', { cookie: student })).status, 403)
  assert.equal(
    (await req('/api/research/reference', { cookie: student, method: 'POST', body: {} })).status,
    403
  )
  assert.equal((await req('/api/research/bundles/constructor', { cookie: admin })).status, 404)
  assert.equal((await req('/api/research/bundles', { cookie: admin })).status, 200)
  assert.match(
    (await req('/api/research/export?format=zip', { cookie: admin })).headers.get('content-type'),
    /application\/zip/
  )
})
test('anonymous users and students cannot call admin endpoints', async () => {
  assert.equal((await req('/api/admin/courses')).status, 401)
  assert.equal((await req('/api/admin/courses', { cookie: student })).status, 403)
  assert.equal((await req('/api/admin/courses', { cookie: admin })).status, 200)
})
test('lesson access requires enrollment, and completion is idempotent', async () => {
  const c = sampleCourses[0],
    l = c.modules[0].lessons[0]
  assert.equal((await req('/api/lessons/' + l.id, { cookie: student })).status, 403)
  assert.equal(
    (await req('/api/courses/' + c.id + '/enroll', { method: 'POST', body: {}, cookie: student }))
      .status,
    200
  )
  const lesson = await req('/api/lessons/' + l.id, { cookie: student })
  assert.equal(lesson.data.lesson.title, l.title)
  assert.equal((await req('/api/modules/' + c.modules[0].id, { cookie: student })).status, 200)
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await req('/api/lessons/' + l.id + '/progress', {
          method: 'PUT',
          body: { completed: true },
          cookie: student,
        })
      ).status,
      200
    )
  const summary = await req('/api/learning', { cookie: student })
  assert.equal(summary.data.completed.length, 1)
  assert.equal(summary.data.courses[0].completed_count, 1)
})
test('quiz endpoint hides answers, rejects incomplete submission and scores on server', async () => {
  const q = sampleCourses[0].modules[0].quiz
  const question = await req('/api/quizzes/' + q.id, { cookie: student })
  assert.equal(question.status, 200)
  assert.equal(JSON.stringify(question.data).includes('is_correct'), false)
  assert.equal(
    (
      await req('/api/quizzes/' + q.id + '/submit', {
        method: 'POST',
        body: { requestId: randomUUID(), answers: [] },
        cookie: student,
      })
    ).status,
    400
  )
  const id = randomUUID(),
    body = {
      requestId: id,
      answers: q.questions.map((x) => ({
        questionId: x.id,
        optionId: x.options.find((o) => o.is_correct).id,
      })),
    }
  const r = await req('/api/quizzes/' + q.id + '/submit', { method: 'POST', body, cookie: student })
  assert.equal(r.status, 200)
  assert.equal(Number(r.data.result.percentage), 100)
  attempt = id
  assert.equal(
    (await req('/api/quizzes/' + q.id + '/submit', { method: 'POST', body, cookie: student })).data
      .result.id,
    id
  )
  assert.equal(Number((await db.query('SELECT count(*) FROM quiz_attempts')).rows[0].count), 1)
})
test('result ownership prevents access to another student result', async () => {
  assert.equal((await req('/api/results/' + attempt, { cookie: other })).status, 404)
  assert.equal((await req('/api/results/' + attempt, { cookie: student })).status, 200)
})
test('preferences round-trip and invalid preference values are rejected', async () => {
  const prefs = { ...defaultPreferences, fontScale: 1.8, highContrast: true }
  assert.equal(
    (await req('/api/preferences', { method: 'PUT', cookie: student, body: prefs })).status,
    200
  )
  assert.deepEqual((await req('/api/preferences', { cookie: student })).data.preferences, prefs)
  assert.equal(
    (
      await req('/api/preferences', {
        method: 'PUT',
        cookie: student,
        body: { ...prefs, fontScale: 99 },
      })
    ).status,
    400
  )
  assert.equal((await req('/api/preferences', { cookie: other })).data.preferences.fontScale, 1)
})
test('student overview exposes only the enrolled outline and the learner’s last submission', async () => {
  const s = (await req('/api/learning', { cookie: student })).data
  const c = sampleCourses[0]
  assert.equal(s.courses.length, 1)
  assert.deepEqual(
    s.courses[0].lessons.map((l) => l.id),
    c.modules.flatMap((m) => m.lessons.map((l) => l.id))
  )
  assert.equal(s.courses[0].lessons[0].completed, true)
  assert.equal(s.courses[0].lessons[1].completed, false)
  assert.equal(s.courses[0].quizzes[0].last_attempt_id, attempt)
  assert.equal(s.courses[0].quizzes[1].last_attempt_id, null)
  assert.equal(s.attemptCount, 1)
  assert.ok(!JSON.stringify(s).includes('is_correct'))
  assert.ok(!JSON.stringify(s).includes(c.modules[0].lessons[0].content.slice(0, 20)))
  const otherData = (await req('/api/learning', { cookie: other })).data
  assert.deepEqual(otherData.courses, [])
  assert.equal(otherData.attemptCount, 0)
})
test('administrators manage courses without entering the student enrollment flow', async () => {
  assert.equal((await req('/api/learning', { cookie: admin })).status, 403)
  assert.equal(
    (
      await req('/api/courses/' + sampleCourses[0].id + '/enroll', {
        method: 'POST',
        body: {},
        cookie: admin,
      })
    ).status,
    403
  )
  assert.equal((await req('/api/admin/courses', { cookie: admin })).status, 200)
})
test('legacy settings load light mode by default and new preferences round-trip', async () => {
  const { darkMode, ...legacy } = defaultPreferences
  await db.query(
    'INSERT INTO accessibility_preferences(user_id,settings) SELECT id,$1 FROM users WHERE email=$2 ON CONFLICT(user_id) DO UPDATE SET settings=EXCLUDED.settings',
    [JSON.stringify(legacy), 'other@test.invalid']
  )
  assert.deepEqual(
    (await req('/api/preferences', { cookie: other })).data.preferences,
    defaultPreferences
  )
  assert.equal(
    (
      await req('/api/preferences', {
        method: 'PUT',
        cookie: other,
        body: { ...legacy, darkMode: true },
      })
    ).status,
    200
  )
  assert.equal((await req('/api/preferences', { cookie: other })).data.preferences.darkMode, true)
  assert.equal((await req('/api/preferences', { cookie: student })).data.preferences.darkMode, false)
  assert.equal(
    (
      await req('/api/preferences', {
        method: 'PUT',
        cookie: other,
        body: { ...legacy, darkMode: 'yes' },
      })
    ).status,
    400
  )
  assert.equal(
    (await req('/api/preferences', { method: 'PUT', cookie: other, body: legacy })).data.preferences
      .darkMode,
    false
  )
})
test('admin creates a course, module, lesson and quiz', async () => {
  const c = await req('/api/admin/courses', {
    method: 'POST',
    cookie: admin,
    body: {
      title: 'Testing course',
      description: 'A course for integration testing.',
      level: 'Beginner',
      published: false,
    },
  })
  assert.equal(c.status, 201)
  const m = await req('/api/admin/courses/' + c.data.id + '/modules', {
    method: 'POST',
    cookie: admin,
    body: { title: 'Testing module', position: 1 },
  })
  assert.equal(m.status, 201)
  const l = await req('/api/admin/modules/' + m.data.id + '/lessons', {
    method: 'POST',
    cookie: admin,
    body: { title: 'Testing lesson', content: 'Test lesson content stored in PostgreSQL.', position: 1 },
  })
  assert.equal(l.status, 201)
  const q = await req('/api/admin/modules/' + m.data.id + '/quiz', {
    method: 'PUT',
    cookie: admin,
    body: {
      title: 'Testing quiz',
      pass_percent: 70,
      questions: [
        {
          prompt: 'Choose the correct option',
          options: [
            { text: 'Correct', is_correct: true },
            { text: 'Wrong', is_correct: false },
          ],
        },
      ],
    },
  })
  assert.equal(q.status, 200)
  assert.equal((await req('/api/courses/' + c.data.id)).status, 404)
  assert.equal(
    (await req('/api/admin/courses/' + c.data.id, { cookie: admin })).data.course.modules[0].lessons
      .length,
    1
  )
})
test('invalid quiz keys and unsafe media values are rejected', async () => {
  const m = sampleCourses[0].modules[0]
  const bad = await req('/api/admin/modules/' + m.id + '/quiz', {
    method: 'PUT',
    cookie: admin,
    body: {
      title: 'Invalid quiz',
      pass_percent: 70,
      questions: [
        {
          prompt: 'Which option?',
          options: [
            { text: 'A', is_correct: true },
            { text: 'B', is_correct: true },
          ],
        },
      ],
    },
  })
  assert.equal(bad.status, 400)
  const media = await req('/api/admin/lessons/' + m.lessons[0].id, {
    method: 'PUT',
    cookie: admin,
    body: {
      title: 'Safe lesson',
      content: 'Enough text here.',
      position: 1,
      video_url: 'javascript:alert(1)',
    },
  })
  assert.equal(media.status, 400)
})
test('unpublishing blocks enrolled content without deleting existing results', async () => {
  const c = sampleCourses[0]
  const body = { title: c.title, description: c.description, level: c.level, published: false }
  assert.equal(
    (await req('/api/admin/courses/' + c.id, { method: 'PUT', cookie: admin, body })).status,
    200
  )
  assert.equal(
    (await req('/api/lessons/' + c.modules[0].lessons[0].id, { cookie: student })).status,
    403
  )
  const unpublished = (await req('/api/learning', { cookie: student })).data
  assert.deepEqual(unpublished.courses, [])
  assert.deepEqual(unpublished.completed, [])
  assert.equal(unpublished.results[0].id, attempt)
  assert.equal((await req('/api/results/' + attempt, { cookie: student })).status, 200)
  await req('/api/admin/courses/' + c.id, {
    method: 'PUT',
    cookie: admin,
    body: { ...body, published: true },
  })
})
test('research imports store measurements, group comparable conditions, and export CSV', async () => {
  for (const stage of ['baseline', 'optimized'])
    for (const value of stage === 'baseline' ? [100, 200, 300, 400, 500] : [50, 100, 150, 200, 250]) {
      const r = await req('/api/research/runs', {
        method: 'POST',
        cookie: admin,
        body: {
          tool: 'profiler',
          stage,
          experiment: 'controlled-test',
          page: '/courses',
          conditions: 'same device, browser, viewport, cache, task and dataset',
          measured_at: new Date().toISOString(),
          metrics: { total_render_ms: value, commit_count: 10 },
          details: { testFixture: true },
        },
      })
      assert.equal(r.status, 201)
    }
  const comparison = await req('/api/research/comparison', { cookie: admin })
  const m = comparison.data.groups[0].metrics.find((x) => x.key === 'total_render_ms')
  assert.equal(m.baseline, 300)
  assert.equal(m.optimized, 150)
  assert.equal(m.improvementPercent, 50)
  const csv = await req('/api/research/export?format=csv', { cookie: admin })
  assert.match(csv.data, /controlled-test/)
  assert.equal((await req('/api/research/runs', { cookie: student })).status, 403)
})
test('manual checklist derives counts; incomplete and invalid reports are rejected', () => {
  const fields = {
    tool: 'manual',
    stage: 'baseline',
    experiment: 'manual-check',
    page: '/',
    conditions: 'documented test conditions',
    measured_at: new Date().toISOString(),
    details: { checks: [{ criterion: 'Keyboard', status: 'untested', notes: '' }] },
  }
  assert.deepEqual(normalizeRun(fields).metrics, { manual_pass: 0, manual_fail: 0, manual_untested: 1 })
  assert.throws(() => normalizeRun({ ...fields, tool: 'lighthouse', report: {} }))
  assert.throws(() =>
    normalizeRun({ ...fields, tool: 'battery', metrics: { energy_mwh: 20 }, details: {} })
  )
})
test('duplicate measurements cannot be relabelled as independent runs', async () => {
  const body = {
    tool: 'axe',
    stage: 'baseline',
    experiment: 'unique-run-test',
    page: '/',
    conditions: 'documented device and task',
    measured_at: new Date().toISOString(),
    metrics: { violations: 2, incomplete: 1 },
    details: { testFixture: true },
  }
  assert.equal((await req('/api/research/runs', { method: 'POST', cookie: admin, body })).status, 201)
  const duplicate = await req('/api/research/runs', {
    method: 'POST',
    cookie: admin,
    body: { ...body, stage: 'optimized' },
  })
  assert.equal(duplicate.status, 409)
})
test('Lighthouse import uses measured values and rejects mismatched pages', () => {
  const report = {
    lighthouseVersion: 'test-fixture',
    fetchTime: new Date().toISOString(),
    finalUrl: 'http://localhost:3001/courses',
    categories: { performance: { score: 0.8 }, accessibility: { score: 0.95 } },
    audits: {
      'largest-contentful-paint': { numericValue: 1234 },
      'cumulative-layout-shift': { numericValue: 0.01 },
    },
  }
  const body = {
    tool: 'lighthouse',
    stage: 'baseline',
    experiment: 'lh-test',
    page: '/courses',
    conditions: 'documented test conditions',
    measured_at: new Date().toISOString(),
    report,
  }
  const normalized = normalizeRun(body)
  assert.equal(normalized.metrics.performance_score, 80)
  assert.equal(normalized.metrics.lcp_ms, 1234)
  assert.equal(normalized.metrics.tbt_ms, undefined)
  assert.throws(() => normalizeRun({ ...body, page: '/' }))
})
const campus = (path, method = 'GET', body, cookie = admin) =>
  req('/api/admin/campus/' + path, { method, body, cookie })
const makeStudent = (email, courses = []) =>
  campus('students', 'POST', { name: 'Campus Learner', email, password, courses })
let classCourse, learner, peer, learnerCookie, register
test('Campus requires an admin for reports, rosters and record changes', async () => {
  assert.equal((await req('/api/admin/campus/summary')).status, 401)
  for (const path of ['reports', 'summary', 'classes', 'roster/' + sampleCourses[0].id])
    assert.equal((await campus(path, 'GET', undefined, student)).status, 403)
  assert.equal((await campus('students', 'POST', {}, student)).status, 403)
  assert.equal((await req('/api/attendance', { cookie: admin })).status, 403)
  assert.equal((await campus('reports')).data.attempts[0].course, sampleCourses[0].title)
})
test('Create student and course assignments atomically, with no role override', async () => {
  const c = await req('/api/admin/courses', {
    method: 'POST',
    cookie: admin,
    body: {
      title: 'Campus lab',
      description: 'A class designed for enrolment tests.',
      level: 'Beginner',
      published: true,
      assigned_only: true,
    },
  })
  assert.equal(c.status, 201)
  classCourse = c.data.id
  assert.equal((await campus('roster/' + classCourse)).data.course.assigned_only, true)
  const email = 'campus@test.invalid'
  assert.equal(
    (await campus('students', 'POST', { name: 'Forbidden Role', email, password, role: 'admin' }))
      .status,
    400
  )
  assert.equal((await makeStudent(email, [classCourse, randomUUID()])).status, 409)
  const result = await makeStudent(email, [classCourse])
  assert.equal(result.status, 201)
  learner = result.data.id
  assert.equal((await makeStudent(email)).status, 409)
  const session = await req('/api/auth/login', { method: 'POST', body: { email, password } })
  learnerCookie = session.cookie
  assert.equal(session.status, 200)
  assert.equal((await campus('summary', 'GET', undefined, learnerCookie)).status, 403)
  const otherAccount = await makeStudent('campus-peer@test.invalid')
  assert.equal(otherAccount.status, 201)
  peer = otherAccount.data.id
  const list = await campus('roster/' + classCourse)
  assert.equal(list.data.students.filter((s) => s.enrolled).length, 1)
  assert.ok(!JSON.stringify(list.data).includes('password'))
})
test('Assigned courses prevent self enrolment and validate entire batch', async () => {
  const path = 'roster/' + classCourse
  assert.equal((await campus(path, 'PUT', { assigned_only: true })).status, 200)
  assert.equal(
    (await req('/api/courses/' + classCourse + '/enroll', { method: 'POST', body: {}, cookie: student }))
      .status,
    403
  )
  assert.equal((await campus(path, 'PUT', { students: [peer, randomUUID()], enroll: true })).status, 400)
  assert.equal((await campus(path)).data.students.filter((s) => s.enrolled).length, 1)
  assert.equal((await campus(path, 'PUT', { students: [learner, peer], enroll: true })).data.changes, 1)
  assert.equal((await campus(path, 'PUT', { students: [peer], enroll: false })).data.changes, 1)
})
test('Registers start unmarked, reject duplicate class names and refuse an empty class', async () => {
  const body = { title: 'Lab 1', date: '2026-12-11', course: classCourse }
  assert.equal((await campus('classes', 'POST', { ...body, date: '2026-02-29' })).status, 400)
  const result = await campus('classes', 'POST', body)
  assert.equal(result.status, 201)
  register = 'classes/' + result.data.id
  assert.equal((await campus('classes', 'POST', body)).status, 409)
  assert.equal((await campus('classes?course=' + classCourse)).data.classes[0].missing, 1)
  const rows = (await campus(register)).data.entries
  assert.equal(rows.length, 1)
  assert.equal(rows[0].status, 'unmarked')
  assert.equal((await req('/api/attendance', { cookie: learnerCookie })).data.attendance.length, 0)
  await campus('roster/' + classCourse, 'PUT', { students: [learner], enroll: false })
  assert.equal((await campus('classes', 'POST', { ...body, title: 'Lab 2' })).status, 400)
  assert.equal((await campus(register)).data.entries[0].student_id, learner)
})
test('Keep existing marks, add new enrolments and reject stale or mismatched updates', async () => {
  const mark = { student_id: learner, status: 'late', note: 'Bus delayed' }
  const save = { revision: 1, date: '2026-12-11', title: 'Lab 1', entries: [mark] }
  const result = await campus(register, 'PUT', save)
  assert.equal(result.status, 200)
  assert.equal((await campus(register, 'PUT', save)).status, 409)
  await campus('roster/' + classCourse, 'PUT', { students: [learner, peer], enroll: true })
  assert.equal((await campus(register, 'PUT', { revision: 2, action: 'refresh' })).data.changed, 1)
  for (const entries of [
    [mark],
    [mark, mark],
    [
      { ...mark, status: 'absent' },
      { ...mark, student_id: randomUUID() },
    ],
    [mark, { student_id: peer, status: 'unknown' }],
  ])
    assert.equal((await campus(register, 'PUT', { ...save, revision: 3, entries })).status, 400)
  const rows = (await campus(register)).data.entries
  assert.equal(rows.find((e) => e.student_id === learner).status, 'late')
  assert.equal(rows.find((e) => e.student_id === peer).status, 'unmarked')
  assert.equal(
    (
      await campus(register, 'PUT', {
        ...save,
        revision: 3,
        entries: [mark, { student_id: peer, status: 'absent', note: 'Peer note' }],
      })
    ).status,
    200
  )
})
test('Student attendance only shows personal marks, filters use inclusive dates, void removes results', async () => {
  const mine = await req('/api/attendance', { cookie: learnerCookie })
  assert.equal(mine.data.attendance.length, 1)
  assert.equal(mine.data.attendance[0].note, 'Bus delayed')
  assert.equal(JSON.stringify(mine.data).includes('Peer note'), false)
  assert.equal((await req('/api/attendance', { cookie: student })).data.attendance.length, 0)
  const filter = 'reports?course=' + classCourse + '&from=2026-12-11&to=2026-12-11'
  assert.equal((await campus(filter)).data.attendance.length, 2)
  assert.equal((await campus(filter + '&student=' + peer)).data.attendance[0].status, 'absent')
  assert.equal((await campus('reports?to=2026-12-10')).data.attendance.length, 0)
  assert.equal((await campus('reports?from=2026-12-11&to=2026-12-10')).status, 400)
  assert.equal((await campus(register, 'PUT', { action: 'void', revision: 4 })).status, 200)
  assert.equal((await campus(filter)).data.attendance.length, 0)
  assert.equal((await campus(register)).status, 404)
  assert.equal((await req('/api/attendance', { cookie: learnerCookie })).data.attendance.length, 0)
})
test('Attendance rates exclude excused and unmarked and count late as attended', async () => {
  const { totals, byStudent } = await import('../shared/attendance.mjs')
  const items = ['unmarked', 'excused', 'present', 'absent', 'late'].map((status) => ({
    name: 'Student',
    student_id: peer,
    status,
  }))
  assert.equal(totals(items).rate, 66.7)
  assert.equal(totals(items.slice(0, 2)).rate, null)
  assert.equal(byStudent(items)[0].counted, 3)
})
test('New settings persist and reject invalid values, changing student email revokes logins', async () => {
  const prefs = {
    ...defaultPreferences,
    typeface: 'serif',
    readingGuide: 'line',
    accent: 'teal',
    pauseDecorations: true,
    openTranscripts: true,
    voiceRate: 1.5,
  }
  assert.equal(
    (await req('/api/preferences', { method: 'PUT', body: prefs, cookie: learnerCookie })).status,
    200
  )
  assert.deepEqual((await req('/api/preferences', { cookie: learnerCookie })).data.preferences, prefs)
  assert.equal(
    (
      await req('/api/preferences', {
        method: 'PUT',
        body: { ...prefs, voiceRate: 6 },
        cookie: learnerCookie,
      })
    ).status,
    400
  )
  assert.equal(
    (
      await campus('students/' + learner, 'PUT', {
        name: 'Edited learner',
        email: 'edited@test.invalid',
      })
    ).status,
    200
  )
  assert.equal((await req('/api/attendance', { cookie: learnerCookie })).status, 401)
})
test('Content removal requires the current title and respects role checks', async () => {
  const result = await req('/api/admin/courses/' + classCourse + '/modules', {
    method: 'POST',
    cookie: admin,
    body: { title: 'Practice module', position: 1 },
  })
  const path = 'content/modules/' + result.data.id
  const confirmTitle = 'Practice module'
  assert.equal((await campus(path, 'DELETE', { confirmTitle }, student)).status, 403)
  assert.equal((await campus(path, 'DELETE', { confirmTitle: 'Earlier title' })).status, 409)
  assert.equal((await campus(path, 'DELETE', { confirmTitle })).status, 200)
  assert.equal((await campus(path, 'DELETE', { confirmTitle })).status, 404)
})
test('changing a password revokes every session for that account', async () => {
  const another = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'other@test.invalid', password },
  })
  const changed = await req('/api/profile/password', {
    method: 'POST',
    cookie: other,
    body: { currentPassword: password, newPassword: 'New-test-password-681!' },
  })
  assert.equal(changed.status, 200)
  assert.equal((await req('/api/learning', { cookie: other })).status, 401)
  assert.equal((await req('/api/learning', { cookie: another.cookie })).status, 401)
  const back = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'other@test.invalid', password: 'New-test-password-681!' },
  })
  assert.equal(back.status, 200)
  await req('/api/profile/password', {
    method: 'POST',
    cookie: back.cookie,
    body: { currentPassword: 'New-test-password-681!', newPassword: password },
  })
})
test('comparison keeps mismatched conditions separate and zero baseline undefined', () => {
  const base = {
    tool: 'axe',
    experiment: 'a',
    page: '/',
    conditions: 'same',
    stage: 'baseline',
    metrics: { violations: 0 },
  }
  const groups = compareRuns([
    base,
    { ...base, stage: 'optimized', metrics: { violations: 0 } },
    { ...base, conditions: 'different' },
  ])
  assert.equal(groups.length, 2)
  assert.equal(groups[0].metrics[0].improvementPercent, null)
  assert.equal(groups[1].metrics[0].optimized, null)
})
test('CSV formula injection is neutralized', () => {
  const csv = runsCsv([
    {
      id: 'x',
      experiment: '=HYPERLINK("bad")',
      tool: 'axe',
      stage: 'baseline',
      page: '/',
      conditions: 'test',
      metrics: { violations: 1 },
    },
  ])
  assert.ok(csv.includes("'=HYPERLINK"))
})
test('field telemetry accepts known metrics and computes database percentiles', async () => {
  for (const value of [10, 20, 30])
    assert.equal(
      (
        await req('/api/research/telemetry', {
          method: 'POST',
          cookie: student,
          body: { metric: 'LCP', value, page: '/' },
        })
      ).status,
      200
    )
  const r = await req('/api/research/telemetry', { cookie: admin })
  assert.equal(Number(r.data.samples[0].median), 20)
  assert.equal(Number(r.data.samples[0].p75), 25)
})
test('suspending a student revokes sessions and preserves records', async () => {
  const id = (await req('/api/auth/me', { cookie: student })).data.user.id
  assert.equal(
    (await req('/api/admin/students/' + id, { method: 'PATCH', cookie: admin, body: { active: false } }))
      .status,
    200
  )
  assert.equal((await req('/api/learning', { cookie: student })).status, 401)
  assert.equal(
    Number((await db.query('SELECT count(*) FROM quiz_attempts WHERE user_id=$1', [id])).rows[0].count),
    1
  )
})
test('logout revokes the session token', async () => {
  assert.equal((await req('/api/auth/logout', { method: 'POST', body: {}, cookie: admin })).status, 200)
  assert.equal((await req('/api/admin/students', { cookie: admin })).status, 401)
})
test('Account Version server refuses later-edition endpoints even if called directly', async () => {
  const app = createApp(db, {
      edition: 3,
      production: false,
      origins: [origin],
      allowRegistration: true,
      trustProxy: 0,
    }),
    s = app.listen(0, '127.0.0.1')
  await once(s, 'listening')
  const original = base
  try {
    base = 'http://127.0.0.1:' + s.address().port
    assert.equal((await req('/api/research/runs')).status, 404)
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'other@test.invalid', password },
    })
    assert.equal((await req('/api/learning', { cookie: login.cookie })).status, 404)
  } finally {
    base = original
    await new Promise((r) => s.close(r))
  }
})

test('AIRA returns public sources, rejects invalid requests and protects lesson text', async () => {
  const ask = body => req('/api/aira', { method:'POST', body })
  assert.equal((await req('/api/aira')).data.provider, null)
  assert.equal((await ask({question:' '})).status,400)
  assert.equal((await ask({question:'Explain accessibility',cloud:true})).data.mode,'AI unavailable')
  // A stale browser must not receive a general tutor reply to app commands.
  for(const question of ['Open Accessibility Settings.','Increase font size.','Enable high contrast mode.','Turn on dark mode.','Increase text spacing.','Open Courses.']){
    const result=await ask({question,cloud:true})
    assert.equal(result.data.localCommand,true,question)
    assert.equal(result.data.generated,undefined)
    assert.match(result.data.answer,/Reload AccessLearn/)
  }
  const publicReply = await ask({question:'what is web accessibility'})
  assert.match(publicReply.data.answer,/disabilities/)
  assert.equal((await ask({question:'test',history:Array(13).fill({question:'a',answer:'b'})})).status,400)
  assert.equal(publicReply.data.mode,'Local study tutor')
  const courseReply = await ask({question:'Find Python course content'})
  assert.ok(courseReply.data.sources.some(source=>source.path==='/courses/'+sampleCourses[3].id))
  const variableQuestion='What is a Python variable?'
  const variable=await ask({question:variableQuestion,conversation:true})
  assert.equal(variable.data.mode,'Local study tutor')
  assert.match(variable.data.answer,/Python variable is a name/)
  assert.match(variable.data.answer,/age = 20/)
  const followup=await ask({question:'Give me an example',history:[{question:variableQuestion,answer:variable.data.answer}],conversation:true})
  assert.match(followup.data.answer,/Example in Python/)
  const changed=await ask({question:'What about Java?',history:[{question:variableQuestion,answer:variable.data.answer}],conversation:true})
  assert.match(changed.data.answer,/int age = 20;/)
  const unknown=await ask({question:'What is the capital of India?'})
  assert.equal(unknown.data.mode,'Local tutor limits')
  const lesson = sampleCourses[0].modules[0].lessons[0].id
  assert.equal((await ask({question:'Show this lesson',lesson})).status,403)
})
