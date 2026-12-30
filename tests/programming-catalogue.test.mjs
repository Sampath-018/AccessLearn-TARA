import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { randomUUID } from 'node:crypto'
import { databaseAdapter } from '../server/practice.mjs'
import { migrate } from '../server/migrations.mjs'
import { seedCourses } from '../server/seed.mjs'
import { listCourses } from '../server/catalog.mjs'
import { sampleCourses, legacySampleCourseIds } from '../shared/content.mjs'
import { courseLanguage, courseStudioPath } from '../shared/course-studio.mjs'
import { programLanguages } from '../shared/studio.mjs'
import { samples } from '../src/studio/program-samples.js'

test('each of the four programming courses links to a matching starter and six suitable lessons',()=>{
 assert.deepEqual(sampleCourses.map(c=>c.title),['C Programming','C++ Programming','Java Programming','Python Programming'])
 const ids=[]
 for(const c of sampleCourses){
  const language=courseLanguage(c.id)
  assert.ok(programLanguages[language])
  assert.ok(!legacySampleCourseIds.includes(c.id))
  ids.push(c.id)
  assert.equal(c.modules.length,3)
  for(const m of c.modules){
   ids.push(m.id,m.quiz.id)
   assert.equal(m.lessons.length,2)
   for(const lesson of m.lessons){
    ids.push(lesson.id)
    assert.match(lesson.content,/Practice:/)
    const path=new URL(courseStudioPath(c.id,lesson.id),'http://localhost')
    assert.equal(path.searchParams.get('language'),language)
    assert.ok(samples[Number(path.searchParams.get('sample'))].code[language])
   }
   for(const q of m.quiz.questions){
    assert.equal(q.options.filter(o=>o.is_correct).length,1)
    ids.push(q.id,...q.options.map(o=>o.id))
   }
  }
 }
 assert.equal(new Set(ids).size,ids.length)
 assert.equal(courseStudioPath(randomUUID()),'/studio')
})

test('retiring previous built-in courses preserves old student and teacher records',async()=>{
 const engine=new PGlite(),db=databaseAdapter(engine)
 try{
  await engine.waitReady
  await migrate(db,9,()=>{})
  for(const id of legacySampleCourseIds){
   await db.query("INSERT INTO courses(id,title,description,level,published) VALUES($1,'Legacy course','Old lesson data','Beginner',true)",[id])
  }
  const custom=randomUUID(), student=randomUUID()
  await db.query("INSERT INTO courses(id,title,description,level,published) VALUES($1,'Teacher course','Teacher content','Beginner',true)",[custom])
  await db.query("INSERT INTO users(id,name,email,password_hash) VALUES($1,'Learner','old@test.invalid','unused')",[student])
  await db.query('INSERT INTO enrollments(user_id,course_id) VALUES($1,$2)',[student,legacySampleCourseIds[0]])
  assert.equal(await seedCourses(db,9),4)
  const published=await listCourses(db)
  assert.deepEqual(new Set(published.map(c=>c.id)),new Set([...sampleCourses.map(c=>c.id),custom]))
  assert.equal((await db.query('SELECT 1 FROM enrollments WHERE user_id=$1 AND course_id=$2',[student,legacySampleCourseIds[0]])).rows.length,1)
  assert.equal((await db.query('SELECT count(*)::int AS count FROM courses WHERE published=false')).rows[0].count,3)
  await db.query("UPDATE courses SET title='Edited programming course' WHERE id=$1",[sampleCourses[0].id])
  assert.equal(await seedCourses(db,9),0)
  assert.equal((await db.query('SELECT title FROM courses WHERE id=$1',[sampleCourses[0].id])).rows[0].title,'Edited programming course')
 }finally{await engine.close()}
})

test('lesson upgrade updates untouched content and preserves teacher edits and enrollments',async()=>{
 const engine=new PGlite(),db=databaseAdapter(engine)
 try{
  await engine.waitReady
  await migrate(db,9,()=>{})
  await seedCourses(db,9)
  const {previousProgrammingCourses}=await import('../shared/content.mjs')
  const {upgradeProgrammingLessons}=await import('../server/seed.mjs')
  const old=previousProgrammingCourses.flatMap(c=>c.modules.flatMap(m=>m.lessons))
  for(const lesson of old)await db.query('UPDATE lessons SET content=$1 WHERE id=$2',[lesson.content,lesson.id])
  await db.query("UPDATE lessons SET content='Teacher custom explanation' WHERE id=$1",[old[0].id])
  const student=randomUUID()
  await db.query("INSERT INTO users(id,name,email,password_hash) VALUES($1,'Learner','upgrade@test.invalid','unused')",[student])
  await db.query('INSERT INTO enrollments(user_id,course_id) VALUES($1,$2)',[student,sampleCourses[0].id])
  assert.equal(await upgradeProgrammingLessons(db,9),23)
  assert.equal(await upgradeProgrammingLessons(db,9),0)
  const all=await db.query('SELECT id,content FROM lessons')
  assert.equal(all.rows.length,24)
  const teacher=all.rows.find(l=>l.id===old[0].id)
  assert.equal(teacher.content,'Teacher custom explanation')
  for(const lesson of all.rows.filter(l=>l.id!==old[0].id)){
   assert.match(lesson.content,/Learning objective:/)
   assert.match(lesson.content,/Expected output:/)
   assert.match(lesson.content,/Common mistakes:/)
   assert.match(lesson.content,/Practice:/)
  }
  assert.equal((await db.query('SELECT count(*)::int AS count FROM enrollments')).rows[0].count,1)
 }finally{await engine.close()}
})
