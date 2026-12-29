import { installAssistant } from './aira.mjs'
import { campusRouter, myAttendance } from './routes/campus.mjs'
import { studioRouter } from './routes/studio.mjs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { randomUUID } from 'node:crypto'
import { z, ZodError } from 'zod'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { sampleCourses, publicCourse } from '../shared/content.mjs'
import { userSchema, loginSchema, preferenceSchema, defaultPreferences, uuid } from './validation.mjs'
import {
  hashPassword,
  verifyPassword,
  makeToken,
  tokenHash,
  cookieToken,
  setSessionCookie,
  HttpError,
  requireUser,
  requireEdition,
  recordActivity,
} from './security.mjs'
import { databaseErrorHelp, reportDatabaseError } from './database-errors.mjs'
import { listCourses, courseDetail, enrolled, getQuiz, learningSummary } from './catalog.mjs'
import { adminRouter } from './routes/admin.mjs'
import { researchRouter } from './routes/research.mjs'
import { installGoogleAuth, GOOGLE_ONLY_PASSWORD } from './google-auth.mjs'
const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  created_at: u.created_at,
})
export function createApp(db, config) {
  const app = express()
  app.locals.edition = config.edition
  app.disable('x-powered-by')
  if (config.trustProxy) app.set('trust proxy', config.trustProxy)
  // Only this opaque-origin frame may run student JavaScript. No account or project is embedded.
  app.get('/api/studio-preview', (req, res) => {
    res.set({
      'Content-Security-Policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts",
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    })
    res.sendFile(fileURLToPath(new URL('./studio-frame.html', import.meta.url)))
  })
  app.use((req,res,next)=>{ res.set('Permissions-Policy','microphone=(self)'); next() })
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'script-src': ["'self'"],
          'worker-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:'],
          'media-src': ["'self'", 'https:', 'blob:'],
          'connect-src': ["'self'", 'https:'],
          'upgrade-insecure-requests': config.production ? [] : null,
        },
      },
      strictTransportSecurity: config.production ? undefined : false,
    })
  )
  app.use(express.json({ limit: '2mb' }))
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (!config.origins.includes(req.get('origin')))
        return next(new HttpError(403, 'Request origin is not allowed. Check ALLOWED_ORIGINS in .env.'))
      if (req.get('X-AccessLearn') !== '1' || !req.is('application/json'))
        return next(new HttpError(403, 'A same-origin JSON request is required.'))
    }
    next()
  })
  const generalLimit = rateLimit({
    windowMs: 60000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Wait a minute and retry.' },
  })
  app.use('/api', generalLimit)
  app.use('/api', async (req, res, next) => {
    try {
      const token = cookieToken(req)
      if (token) {
        const row = (
          await db.query(
            'SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active=true',
            [tokenHash(token)]
          )
        ).rows[0]
        if (row) req.user = publicUser(row)
      }
      next()
    } catch (e) {
      next(e)
    }
  })
  app.get('/api/health', async (req, res) => {
    await db.query('SELECT 1')
    res.json({ ok: true, edition: config.edition, mode:config.mode||'server' })
  })
  if(config.edition>=4)installAssistant(app,db)
  app.get('/api/meta', (req, res) =>
    res.json({ edition: config.edition, registration: config.allowRegistration })
  )
  app.get('/api/auth/me', (req, res) => res.json({ user: req.user || null }))
  const authLimit = rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many sign-in attempts. Try again after 15 minutes.' },
  })
  async function establish(req, res, user, redirectTo = null, boundSessionHash = null) {
    const token = makeToken()
    await db.transaction(async (tx) => {
      const old = cookieToken(req)
      if (old) await tx.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash(old)])
      if (boundSessionHash) await tx.query('DELETE FROM sessions WHERE token_hash=$1', [boundSessionHash])
      await tx.query('DELETE FROM sessions WHERE expires_at<=now()')
      await tx.query(
        "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '12 hours')",
        [tokenHash(token), user.id]
      )
    })
    setSessionCookie(res, token, config.production)
    if (redirectTo) return res.redirect(303, redirectTo)
    res.json({ user: publicUser(user) })
  }
  installGoogleAuth(app, db, config, authLimit, establish)
  app.post('/api/auth/register', authLimit, async (req, res) => {
    if (!config.allowRegistration)
      throw new HttpError(403, 'Registration is closed. Contact the administrator.')
    const data = userSchema.parse(req.body)
    const hash = await hashPassword(data.password)
    const user = (
      await db.query(
        'INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5) RETURNING *',
        [randomUUID(), data.name, data.email, hash, 'student']
      )
    ).rows[0]
    await recordActivity(db, config.edition, user.id, 'account.register', user.id)
    await establish(req, res, user)
  })
  app.post('/api/auth/login', authLimit, async (req, res) => {
    const data = loginSchema.parse(req.body)
    const user = (await db.query('SELECT * FROM users WHERE email=$1', [data.email])).rows[0]
    // Equal-cost work for absent accounts, without leaking which email exists.
    const valid = user && user.password_hash !== GOOGLE_ONLY_PASSWORD
      ? await verifyPassword(data.password, user.password_hash)
      : (await hashPassword(data.password), false)
    if (!valid || !user.active)
      throw new HttpError(401, 'Email or password is incorrect, or the account is inactive.')
    await establish(req, res, user)
  })
  app.post('/api/auth/logout', async (req, res) => {
    const token = cookieToken(req)
    if (token) await db.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash(token)])
    setSessionCookie(res, '', config.production, true)
    res.json({ ok: true })
  })
  app.patch('/api/profile', requireUser, async (req, res) => {
    const { name } = userSchema.pick({ name: true }).parse(req.body)
    await db.query('UPDATE users SET name=$1 WHERE id=$2', [name, req.user.id])
    res.json({ user: { ...req.user, name } })
  })
  app.post('/api/profile/password', requireUser, authLimit, async (req, res) => {
    const data = z
      .object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128) })
      .strict()
      .parse(req.body)
    const u = (await db.query('SELECT password_hash FROM users WHERE id=$1', [req.user.id])).rows[0]
    if (!u || u.password_hash === GOOGLE_ONLY_PASSWORD || !(await verifyPassword(data.currentPassword, u.password_hash)))
      throw new HttpError(400, 'Current password is incorrect.')
    const hash = await hashPassword(data.newPassword)
    await db.transaction(async (tx) => {
      await tx.query('UPDATE users SET password_hash=$1 WHERE id=$2', [hash, req.user.id])
      await tx.query('DELETE FROM sessions WHERE user_id=$1', [req.user.id])
    })
    setSessionCookie(res, '', config.production, true)
    res.json({ ok: true })
  })
  app.get('/api/courses', async (req, res) =>
    res.json({ courses: config.edition < 4 ? sampleCourses.map(publicCourse) : await listCourses(db) })
  )
  app.get('/api/courses/:id', async (req, res) => {
    const id = uuid.parse(req.params.id)
    const c =
      config.edition < 4
        ? sampleCourses.map(publicCourse).find((x) => x.id === id)
        : await courseDetail(db, id)
    if (!c) throw new HttpError(404, 'Course not found.')
    res.json({ course: c })
  })
  // Student learning data and course-management data use separate workspaces.
  const studentOnly = (req, res, next) =>
    req.user?.role === 'student' ? next() : next(new HttpError(403, 'A student account is required.'))
  app.use(
    [
      '/api/learning',
      '/api/modules',
      '/api/lessons',
      '/api/quizzes',
      '/api/results',
      '/api/courses/:id/enroll',
    ],
    requireUser,
    studentOnly
  )
  app.get('/api/learning', requireUser, requireEdition(4), async (req, res) =>
    res.json(await learningSummary(db, req.user.id))
  )
  app.get('/api/modules/:id', requireUser, requireEdition(4), async (req, res) => {
    const m = (await db.query('SELECT course_id FROM modules WHERE id=$1', [uuid.parse(req.params.id)]))
      .rows[0]
    if (!m) throw new HttpError(404, 'Module not found.')
    if (!(await enrolled(db, req.user.id, m.course_id)))
      throw new HttpError(403, 'Enrollment in the published course is required.')
    const c = await courseDetail(db, m.course_id)
    res.json({
      module: c.modules.find((x) => x.id === req.params.id),
      course: { id: c.id, title: c.title },
    })
  })
  app.post('/api/courses/:id/enroll', requireUser, requireEdition(4), async (req, res) => {
    const id = uuid.parse(req.params.id)
    await db.transaction(async (tx) => {
      const c = (await tx.query('SELECT * FROM courses WHERE id=$1 AND published=true FOR SHARE', [id]))
        .rows[0]
      if (!c) throw new HttpError(404, 'Course not found.')
      if (c.assigned_only) throw new HttpError(403, 'Ask your administrator to assign this course.')
      await tx.query('INSERT INTO enrollments(user_id,course_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [
        req.user.id,
        id,
      ])
    })
    res.json({ ok: true })
  })
  app.get('/api/lessons/:id', requireUser, requireEdition(4), async (req, res) => {
    const id = uuid.parse(req.params.id)
    const l = (
      await db.query(
        'SELECT l.*,m.course_id,m.title AS module_title FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=$1',
        [id]
      )
    ).rows[0]
    if (!l) throw new HttpError(404, 'Lesson not found.')
    if (!(await enrolled(db, req.user.id, l.course_id)))
      throw new HttpError(403, 'Enroll in this published course to open its lessons.')
    res.json({ lesson: l })
  })
  app.put('/api/lessons/:id/progress', requireUser, requireEdition(4), async (req, res) => {
    const id = uuid.parse(req.params.id),
      { completed } = z.object({ completed: z.boolean() }).strict().parse(req.body)
    const l = (
      await db.query(
        'SELECT m.course_id FROM lessons l JOIN modules m ON m.id=l.module_id WHERE l.id=$1',
        [id]
      )
    ).rows[0]
    if (!l || !(await enrolled(db, req.user.id, l.course_id)))
      throw new HttpError(403, 'Enrollment in the published course is required.')
    if (completed)
      await db.query(
        'INSERT INTO lesson_progress(user_id,lesson_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [req.user.id, id]
      )
    else
      await db.query('DELETE FROM lesson_progress WHERE user_id=$1 AND lesson_id=$2', [req.user.id, id])
    res.json({ ok: true })
  })
  app.get('/api/quizzes/:id', requireUser, requireEdition(4), async (req, res) => {
    const q = await getQuiz(db, uuid.parse(req.params.id))
    if (!(await enrolled(db, req.user.id, q.course_id)))
      throw new HttpError(403, 'Enrollment in the published course is required.')
    res.json({ quiz: q })
  })
  app.post('/api/quizzes/:id/submit', requireUser, requireEdition(4), async (req, res) => {
    const id = uuid.parse(req.params.id),
      { requestId, answers } = z
        .object({
          requestId: uuid,
          answers: z
            .array(z.object({ questionId: uuid, optionId: uuid }).strict())
            .min(1)
            .max(30),
        })
        .strict()
        .parse(req.body)
    const result = await db.transaction(async (tx) => {
      const prior = (await tx.query('SELECT * FROM quiz_attempts WHERE id=$1', [requestId])).rows[0]
      if (prior) {
        if (prior.user_id !== req.user.id || prior.quiz_id !== id)
          throw new HttpError(409, 'Attempt identifier conflict.')
        return prior
      }
      await tx.query('SELECT id FROM quizzes WHERE id=$1 FOR SHARE', [id])
      const q = await getQuiz(tx, id, true)
      if (!(await enrolled(tx, req.user.id, q.course_id)))
        throw new HttpError(403, 'Enrollment in the published course is required.')
      if (
        answers.length !== q.questions.length ||
        new Set(answers.map((x) => x.questionId)).size !== answers.length
      )
        throw new HttpError(400, 'Answer every question exactly once.')
      const snapshot = q.questions.map((question) => {
        const choice = answers.find((a) => a.questionId === question.id)
        const selected = question.options.find((o) => o.id === choice?.optionId)
        if (!selected) throw new HttpError(400, 'One of the answers is invalid.')
        const correct = question.options.find((o) => o.is_correct)
        return {
          question: question.prompt,
          selected: selected.text,
          correct: correct.text,
          isCorrect: selected.is_correct,
        }
      })
      const score = snapshot.filter((a) => a.isCorrect).length,
        total = q.questions.length,
        percentage = Math.round((score / total) * 10000) / 100
      const attempt = (
        await tx.query(
          'INSERT INTO quiz_attempts(id,user_id,quiz_id,quiz_title,score,total,percentage,passed,answers) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
          [
            requestId,
            req.user.id,
            id,
            q.title,
            score,
            total,
            percentage,
            percentage >= q.pass_percent,
            JSON.stringify(snapshot),
          ]
        )
      ).rows[0]
      if (config.edition >= 9)
        await tx.query('UPDATE quiz_attempts SET course_ref=$2 WHERE id=$1', [requestId, q.course_id])
      return attempt
    })
    res.json({ result })
  })
  app.get('/api/results/:id', requireUser, requireEdition(4), async (req, res) => {
    const result = (
      await db.query('SELECT * FROM quiz_attempts WHERE id=$1 AND user_id=$2', [
        uuid.parse(req.params.id),
        req.user.id,
      ])
    ).rows[0]
    if (!result) throw new HttpError(404, 'Result not found.')
    res.json({ result })
  })
  app.get('/api/preferences', requireUser, requireEdition(5), async (req, res) => {
    const row = (
      await db.query('SELECT settings FROM accessibility_preferences WHERE user_id=$1', [req.user.id])
    ).rows[0]
    res.json({ preferences: { ...defaultPreferences, ...row?.settings } })
  })
  app.put('/api/preferences', requireUser, requireEdition(5), async (req, res) => {
    const settings = preferenceSchema.parse(req.body)
    await db.query(
      'INSERT INTO accessibility_preferences(user_id,settings) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET settings=EXCLUDED.settings,updated_at=now()',
      [req.user.id, settings]
    )
    res.json({ preferences: settings })
  })
  app.use('/api/admin/campus', campusRouter(db, config))
  app.use('/api/attendance', myAttendance(db))
  app.use('/api/admin', adminRouter(db, config))
  app.use('/api/studio', studioRouter(db))
  app.use('/api/research', researchRouter(db, config))
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }))
  const dist = resolve(config.staticDir || process.env.STATIC_DIR || 'dist')
  if (existsSync(resolve(dist, 'index.html'))) {
    app.use('/assets', express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y' }))
    // A removed hashed bundle is not an SPA route; returning HTML breaks module loading.
    app.use('/assets', (req,res)=>res.set('Cache-Control','no-store').status(404).type('text/plain').send('Asset not found. Refresh AccessLearn.'))
    app.use(express.static(dist, { maxAge: 0, setHeaders(res,path){if(path.endsWith('.html'))res.set('Cache-Control','no-store')} }))
    app.get('/{*path}', (req, res) => {
      if(!req.accepts('html') || /\.[a-z0-9]{1,10}$/i.test(req.path))return res.status(404).set('Cache-Control','no-store').type('text/plain').send('Not found')
      res.set('Cache-Control','no-store').sendFile(resolve(dist, 'index.html'))
    })
  }
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof ZodError)
      return res.status(400).json({
        error: error.issues.map((i) => (i.path.join('.') || 'Input') + ': ' + i.message).join('; '),
      })
    if (error.code === '23505')
      return res.status(409).json({ error: 'This email or record already exists.' })
    if (error.code === '23503')
      return res.status(409).json({ error: 'A related record no longer exists. Refresh and retry.' })
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' })
    if (error.type === 'entity.too.large')
      return res.status(413).json({ error: 'The report is too large (2 MB maximum).' })
    const status = error.status || 503
    if (status >= 500) reportDatabaseError(error, 'Request failed')
    res.status(status).json({
      error:
        status >= 500
          ? config.production
            ? 'The service is temporarily unavailable. Please try again shortly.'
            : databaseErrorHelp(error).message
          : error.message,
      ...(status >= 500 && !config.production ? { code: databaseErrorHelp(error).code } : {}),
    })
  })
  return app
}

