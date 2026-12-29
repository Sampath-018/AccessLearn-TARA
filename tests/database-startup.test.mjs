import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {createApp} from '../server/app.mjs'
import {migrate} from '../server/migrations.mjs'
import {seedCourses} from '../server/seed.mjs'
import {assertDatabaseReady} from '../server/readiness.mjs'
import {databaseOptions} from '../server/db.mjs'
import {databaseErrorHelp} from '../server/database-errors.mjs'
import {hashPassword} from '../server/security.mjs'
import {sampleCourses} from '../shared/content.mjs'
import {defaultPreferences} from '../shared/preferences.mjs'
import {edition as packageEdition} from '../server/config.mjs'

const wrap=engine=>({query:async(sql,params=[])=>{
 if(!params.length&&sql.split(';').filter(x=>x.trim()).length>1)return (await engine.exec(sql)).at(-1)
 return engine.query(sql,params)
},transaction:fn=>engine.transaction(tx=>fn(wrap(tx)))})
const origin='http://localhost:5173',password='Disposable-fixture-681!'

test('missing and example settings fail without exposing credentials',()=>{
 assert.throws(()=>databaseOptions({}),{code:'DATABASE_CONFIG_MISSING'})
 assert.throws(()=>databaseOptions({DATABASE_URL:'not-a-url'}),{code:'DATABASE_CONFIG_INVALID'})
 assert.throws(()=>databaseOptions({DATABASE_URL:'postgresql://accesslearn:CHANGE_ME@localhost/accesslearn'}),{code:'DATABASE_CONFIG_PLACEHOLDER'})
 const value='postgresql://accesslearn:'+encodeURIComponent('p@ss:#$%special')+'@localhost:5432/accesslearn'
 assert.equal(databaseOptions({DATABASE_URL:value}).connectionString,value)
 for(const error of [{code:'28P01',message:value},{code:'3D000',message:value},{errors:[{code:'ECONNREFUSED',message:value}]},{message:value}]){
  const help=databaseErrorHelp(error)
  assert.ok(help.message.length>20);assert.equal(help.message.includes(value),false)
 }
 assert.equal(databaseErrorHelp({errors:[{code:'ECONNREFUSED'}]}).code,'ECONNREFUSED')
})

test('development startup stops before Vite when database settings are missing',{skip:packageEdition===2},()=>{
 const result=spawnSync(process.execPath,['scripts/dev.mjs'],{cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:15000,env:{...process.env,DATABASE_URL:'',NODE_ENV:'development'}})
 assert.equal(result.status,1,result.stdout+result.stderr)
 assert.match(result.stderr,/DATABASE_CONFIG_MISSING/)
 assert.doesNotMatch(result.stdout,/VITE v|Local:.*5173/)
})

test('readiness distinguishes a fresh database, skipped upgrades, gaps and damaged tables',async()=>{
 const pg=new PGlite(),db=wrap(pg)
 try{
  await assert.rejects(assertDatabaseReady(db,6),{code:'DATABASE_SCHEMA_MISSING'})
  await migrate(db,3,()=>{});await assertDatabaseReady(db,3)
  await assert.rejects(assertDatabaseReady(db,6),{code:'DATABASE_UPGRADE_REQUIRED'})
  await migrate(db,8,()=>{});await assertDatabaseReady(db,8)
  const saved=(await db.query('DELETE FROM schema_migrations WHERE version=5 RETURNING *')).rows[0]
  await assert.rejects(assertDatabaseReady(db,8),{code:'DATABASE_UPGRADE_REQUIRED'})
  await db.query('INSERT INTO schema_migrations(version,checksum) VALUES($1,$2)',[5,saved.checksum])
  await db.query('ALTER TABLE audit_history RENAME TO test_missing_history')
  await assert.rejects(assertDatabaseReady(db,8),{code:'DATABASE_SCHEMA_DAMAGED'})
  await db.query('ALTER TABLE test_missing_history RENAME TO audit_history')
  await db.query("UPDATE schema_migrations SET checksum='wrong' WHERE version=6")
  await assert.rejects(assertDatabaseReady(db,8),{code:'DATABASE_MIGRATION_CHANGED'})
 }finally{await pg.close()}
})

for(const edition of [6,7,8,9])test('V'+edition+' fresh database supports student learning, preferences and admin activity',async()=>{
 const pg=new PGlite(),db=wrap(pg)
 let server
 try{
  await migrate(db,edition,()=>{});await seedCourses(db,edition);await assertDatabaseReady(db,edition)
  const adminId=randomUUID()
  await db.query("INSERT INTO users(id,name,email,password_hash,role) VALUES($1,'Teacher','teacher@test.invalid',$2,'admin')",[adminId,await hashPassword(password)])
  server=createApp(db,{edition,production:false,origins:[origin],allowRegistration:true,trustProxy:0}).listen(0,'127.0.0.1')
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  async function request(path,{method='GET',body,cookie}={}){
   const response=await fetch(base+'/api'+path,{method,headers:{Origin:origin,'X-AccessLearn':'1','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)})
   return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]}
  }
  const student=await request('/auth/register',{method:'POST',body:{name:'Student',email:'student@test.invalid',password}})
  assert.equal(student.status,200,JSON.stringify(student.data))
  const admin=await request('/auth/login',{method:'POST',body:{email:'teacher@test.invalid',password}})
  assert.equal(admin.status,200)
  for(const path of ['/admin/overview','/admin/students','/admin/courses','/admin/activity'])assert.equal((await request(path,{cookie:admin.cookie})).status,200,path)
  const course=sampleCourses[0],lesson=course.modules[0].lessons[0],quiz=course.modules[0].quiz
  assert.equal((await request('/courses/'+course.id+'/enroll',{method:'POST',body:{},cookie:student.cookie})).status,200)
  assert.equal((await request('/lessons/'+lesson.id+'/progress',{method:'PUT',body:{completed:true},cookie:student.cookie})).status,200)
  const result=await request('/quizzes/'+quiz.id+'/submit',{method:'POST',body:{requestId:randomUUID(),answers:quiz.questions.map(q=>({questionId:q.id,optionId:q.options.find(o=>o.is_correct).id}))},cookie:student.cookie})
  assert.equal(result.status,200);assert.equal(Number(result.data.result.percentage),100)
  const prefs={...defaultPreferences,fontScale:1.5,highContrast:true}
  assert.equal((await request('/preferences',{method:'PUT',body:prefs,cookie:student.cookie})).status,200)
  assert.deepEqual((await request('/preferences',{cookie:student.cookie})).data.preferences,prefs)
  const created=await request('/admin/courses',{method:'POST',body:{title:'Class project',description:'A practical created by the teacher.',level:'Beginner',published:false},cookie:admin.cookie})
  assert.equal(created.status,201)
  assert.ok((await request('/admin/activity',{cookie:admin.cookie})).data.activity.some(row=>row.action==='course.create'))
  const runs=await request('/research/runs',{cookie:admin.cookie})
  assert.equal((await request('/admin/campus/summary',{cookie:admin.cookie})).status,edition>=9?200:404)
  assert.equal(runs.status,edition>=7?200:404)
  if(edition===6)assert.match(runs.data.error,/To be done/)
  if(edition>=7){
   const run=await request('/research/runs',{method:'POST',cookie:admin.cookie,body:{tool:'manual',stage:'baseline',experiment:'isolated-test',page:'/courses',conditions:'Disposable API test fixture only',measured_at:new Date().toISOString(),details:{checks:[{criterion:'Test fixture',status:'untested',notes:''}]}}})
   assert.equal(run.status,201,JSON.stringify(run.data))
   assert.equal((await request('/research/comparison',{cookie:admin.cookie})).status,edition>=8?200:404)
  }
  await migrate(db,edition,()=>{});assert.equal(await seedCourses(db,edition),0)
  assert.equal(Number((await db.query('SELECT count(*) FROM lesson_progress')).rows[0].count),1)
  assert.equal(Number((await db.query('SELECT count(*) FROM quiz_attempts')).rows[0].count),1)
 }finally{if(server)await new Promise(resolve=>server.close(resolve));await pg.close()}
})

test('Upgrades through Campus preserve existing accounts, course edits and activity',async()=>{
 const pg=new PGlite(),db=wrap(pg)
 try{
  await migrate(db,6,()=>{});await seedCourses(db,6)
  const id=randomUUID()
  await db.query("INSERT INTO users(id,name,email,password_hash) VALUES($1,'Existing student','existing@test.invalid',$2)",[id,await hashPassword(password)])
  await db.query("UPDATE courses SET title='Existing classroom edit' WHERE id=$1",[sampleCourses[0].id])
  await db.query("INSERT INTO audit_history(actor_id,action) VALUES($1,'test.fixture')",[id])
  for(const edition of [7,8,9]){
   await migrate(db,edition,()=>{});assert.equal(await seedCourses(db,edition),0);await assertDatabaseReady(db,edition)
   assert.equal((await db.query('SELECT title FROM courses WHERE id=$1',[sampleCourses[0].id])).rows[0].title,'Existing classroom edit')
   assert.equal(Number((await db.query('SELECT count(*) FROM users')).rows[0].count),1)
   assert.equal(Number((await db.query('SELECT count(*) FROM audit_history')).rows[0].count),1)
  }
 }finally{await pg.close()}
})
