import { HttpError } from './security.mjs'
export async function listCourses(db, admin = false) {
  const { rows } = await db.query(
    'SELECT c.*, (SELECT count(*)::int FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=c.id) AS lessons_count FROM courses c ' +
      (admin ? '' : 'WHERE c.published=true ') +
      'ORDER BY c.created_at,c.title'
  )
  return rows
}
export async function courseDetail(db, id, admin = false) {
  const c = (
    await db.query('SELECT * FROM courses WHERE id=$1' + (admin ? '' : ' AND published=true'), [id])
  ).rows[0]
  if (!c) throw new HttpError(404, 'Course not found.')
  c.modules = (
    await db.query('SELECT * FROM modules WHERE course_id=$1 ORDER BY position,id', [id])
  ).rows
  for (const m of c.modules) {
    m.lessons = (
      await db.query('SELECT id,title,position FROM lessons WHERE module_id=$1 ORDER BY position,id', [
        m.id,
      ])
    ).rows
    m.quiz =
      (await db.query('SELECT id,title,pass_percent FROM quizzes WHERE module_id=$1', [m.id])).rows[0] ||
      null
  }
  c.lessons_count = c.modules.reduce((n, m) => n + m.lessons.length, 0)
  return c
}
export async function enrolled(db, userId, courseId) {
  return !!(
    await db.query(
      'SELECT 1 FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.user_id=$1 AND e.course_id=$2 AND c.published=true',
      [userId, courseId]
    )
  ).rows.length
}
export async function getQuiz(db, id, answers = false) {
  const q = (
    await db.query(
      'SELECT q.*,m.course_id,c.published FROM quizzes q JOIN modules m ON m.id=q.module_id JOIN courses c ON c.id=m.course_id WHERE q.id=$1',
      [id]
    )
  ).rows[0]
  if (!q) throw new HttpError(404, 'Quiz not found.')
  q.questions = (
    await db.query(
      'SELECT id,prompt,position FROM quiz_questions WHERE quiz_id=$1 ORDER BY position,id',
      [id]
    )
  ).rows
  for (const question of q.questions)
    question.options = (
      await db.query(
        'SELECT id,text,position' +
          (answers ? ',is_correct' : '') +
          ' FROM quiz_options WHERE question_id=$1 ORDER BY position,id',
        [question.id]
      )
    ).rows
  return q
}
export async function learningSummary(db, userId) {
  // Only published, enrolled outlines. Keep lesson bodies and answer keys out
  // of this response. Resolve equal position values just like courseDetail.
  const courses = (
    await db.query(
      `
    SELECT c.* FROM courses c JOIN enrollments e ON e.course_id=c.id
    WHERE e.user_id=$1 AND c.published=true ORDER BY e.created_at DESC,c.id`,
      [userId]
    )
  ).rows
  const byId = new Map(
    courses.map((course) => {
      Object.assign(course, { lessons: [], quizzes: [], completed_count: 0, lessons_count: 0 })
      return [course.id, course]
    })
  )
  const completed = []
  if (courses.length) {
    const ids = [...byId.keys()]
    const lessons = (
      await db.query(
        `
      SELECT m.course_id, m.title AS module_title, l.module_id, l.id, l.title,
             p.lesson_id IS NOT NULL AS completed
      FROM modules m JOIN lessons l ON l.module_id=m.id
      LEFT JOIN lesson_progress p ON p.lesson_id=l.id AND p.user_id=$1
      WHERE m.course_id=ANY($2::uuid[])
      ORDER BY m.position,m.id,l.position,l.id`,
        [userId, ids]
      )
    ).rows
    for (const lesson of lessons) {
      const course = byId.get(lesson.course_id)
      course.lessons.push(lesson)
      course.lessons_count++
      if (lesson.completed) {
        course.completed_count++
        completed.push(lesson.id)
      }
    }
    const quizzes = (
      await db.query(
        `
      SELECT m.course_id,m.title AS module_title,q.module_id,q.id,q.title,
             q.pass_percent,a.id AS last_attempt_id,a.passed,a.percentage
      FROM modules m JOIN quizzes q ON q.module_id=m.id
      LEFT JOIN LATERAL (
        SELECT id,passed,percentage FROM quiz_attempts
        WHERE quiz_id=q.id AND user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1
      ) a ON true
      WHERE m.course_id=ANY($2::uuid[]) ORDER BY m.position,m.id`,
        [userId, ids]
      )
    ).rows
    for (const quiz of quizzes) byId.get(quiz.course_id).quizzes.push(quiz)
  }
  const results = (
    await db.query(
      `
    SELECT id,quiz_id,quiz_title,score,total,percentage,passed,created_at,
           count(*) OVER()::int AS total_attempts
    FROM quiz_attempts WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 200`,
      [userId]
    )
  ).rows
  return { courses, completed, results, attemptCount: results[0]?.total_attempts ?? 0 }
}
