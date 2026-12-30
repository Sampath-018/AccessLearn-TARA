import {sampleCourses,publicCourse,defaultPreferences} from '../../shared/content.mjs'
let user=null,preferences={...defaultPreferences},completed=[],enrollments=[],results=[]
const clone=x=>structuredClone(x)
export async function demoApi(path,options={}){
 const method=options.method||'GET',body=options.body||{}
 const parts=path.split('/')
 if(path==='/auth/me')return {user}
 if(path==='/meta')return {edition:2,registration:false}
 if(path==='/auth/login'){user={id:'demo-'+body.role,name:body.role==='admin'?'Demo Administrator':'Demo Student',email:'demo@example.com',role:body.role};return {user}}
 if(path==='/auth/logout'){user=null;completed=[];enrollments=[];results=[];return {ok:true}}
 if(path==='/preferences'){if(method==='PUT')preferences={...body};return {preferences:clone(preferences)}}
 if(path==='/courses')return {courses:sampleCourses.map(publicCourse)}
 if(parts[1]==='courses'&&parts[2]){
  const course=sampleCourses.find(c=>c.id===parts[2])
  if(!course)throw new Error('Course not found.')
  if(parts[3]==='enroll'){if(!enrollments.includes(course.id))enrollments.push(course.id);return {ok:true}}
  return {course:publicCourse(course)}
 }
 if(path==='/learning')return {courses:sampleCourses.filter(c=>enrollments.includes(c.id)).map(c=>({...publicCourse(c),completed_count:c.modules.flatMap(m=>m.lessons).filter(l=>completed.includes(l.id)).length})),completed:[...completed],results:clone(results)}
 if(parts[1]==='modules'){
  const course=sampleCourses.map(publicCourse).find(c=>c.modules.some(m=>m.id===parts[2]))
  if(!course)throw new Error('Module not found.')
  return {module:course.modules.find(m=>m.id===parts[2]),course:{id:course.id,title:course.title}}
 }
 if(parts[1]==='lessons'){
  const course=sampleCourses.find(c=>c.modules.some(m=>m.lessons.some(l=>l.id===parts[2])))
  const module=course?.modules.find(m=>m.lessons.some(l=>l.id===parts[2]))
  const lesson=module?.lessons.find(l=>l.id===parts[2])
  if(!lesson)throw new Error('Lesson not found.')
  if(parts[3]==='progress'){completed=completed.filter(x=>x!==lesson.id);if(body.completed)completed.push(lesson.id);return {ok:true}}
  return {lesson:{...clone(lesson),course_id:course.id,module_title:module.title}}
 }
 if(parts[1]==='quizzes'){
  const quiz=sampleCourses.flatMap(c=>c.modules).map(m=>m.quiz).find(q=>q.id===parts[2])
  if(!quiz)throw new Error('Quiz not found.')
  if(parts[3]==='submit'){
   const snapshot=quiz.questions.map(q=>{const choice=body.answers.find(a=>a.questionId===q.id);if(!choice)throw new Error('Answer every question.');const selected=q.options.find(o=>o.id===choice.optionId);return {question:q.prompt,selected:selected.text,correct:q.options.find(o=>o.is_correct).text,isCorrect:selected.is_correct}})
   const score=snapshot.filter(a=>a.isCorrect).length,percentage=score/quiz.questions.length*100
   const result={id:body.requestId,quiz_id:quiz.id,quiz_title:quiz.title,score,total:quiz.questions.length,percentage,passed:percentage>=quiz.pass_percent,answers:snapshot,created_at:new Date().toISOString()}
   results.unshift(result);return {result:clone(result)}
  }
  return {quiz:clone(quiz)}
 }
 if(parts[1]==='results')return {result:clone(results.find(r=>r.id===parts[2]))}
 if(path==='/profile')return {user:user={...user,name:body.name}}
 if(path==='/admin/overview')return {students:0,courses:sampleCourses.length,lessons:sampleCourses.reduce((n,c)=>n+c.modules.reduce((m,v)=>m+v.lessons.length,0),0),attempts:results.length}
 throw new Error('To be done. This action is a pending implementation task in the demo.')
}
