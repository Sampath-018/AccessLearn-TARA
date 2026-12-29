import {sampleCourses} from '../shared/content.mjs'
export async function seedCourses(db,edition){
 if(edition<4)return 0
 let added=0
 await db.transaction(async tx=>{
  for(const c of sampleCourses){
   const result=await tx.query('INSERT INTO courses(id,title,description,level,published) VALUES($1,$2,$3,$4,true) ON CONFLICT(id) DO NOTHING RETURNING id',[c.id,c.title,c.description,c.level])
   if(!result.rows.length)continue
   added++
   for(const m of c.modules){
    await tx.query('INSERT INTO modules(id,course_id,title,position) VALUES($1,$2,$3,$4)',[m.id,c.id,m.title,m.position])
    for(const l of m.lessons)await tx.query('INSERT INTO lessons(id,module_id,title,content,transcript,video_url,captions_url,position) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[l.id,m.id,l.title,l.content,l.transcript,l.video_url,l.captions_url,l.position])
    const q=m.quiz
    await tx.query('INSERT INTO quizzes(id,module_id,title,pass_percent) VALUES($1,$2,$3,$4)',[q.id,m.id,q.title,q.pass_percent])
    for(const [i,question] of q.questions.entries()){
     await tx.query('INSERT INTO quiz_questions(id,quiz_id,prompt,position) VALUES($1,$2,$3,$4)',[question.id,q.id,question.prompt,i+1])
     for(const [j,o] of question.options.entries())await tx.query('INSERT INTO quiz_options(id,question_id,text,is_correct,position) VALUES($1,$2,$3,$4,$5)',[o.id,question.id,o.text,o.is_correct,j+1])
    }
   }
  }
 })
 return added
}

