import {sampleCourses,previousProgrammingCourses,legacySampleCourseIds} from '../shared/content.mjs'
export async function seedCourses(db,edition){
 if(edition<4)return 0
 let added=0
 await db.transaction(async tx=>{
  // Retire the previous built-in catalogue, preserving enrollments and results.
  await tx.query('UPDATE courses SET published=false WHERE id=ANY($1::uuid[]) AND published=true',[legacySampleCourseIds])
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


// Upgrade only unmodified V1 lesson bodies. Preserve all IDs, progress,
// custom lessons and teacher edits. Safe to retry after an interrupted upgrade.
export async function upgradeProgrammingLessons(db,edition){
 if(edition<4)return 0
 let updated=0
 const previous=new Map(previousProgrammingCourses.flatMap(c=>c.modules.flatMap(m=>m.lessons.map(l=>[l.id,l.content]))))
 await db.transaction(async tx=>{
  for(const c of sampleCourses)for(const m of c.modules)for(const l of m.lessons){
   const result=await tx.query('UPDATE lessons SET content=$1 WHERE id=$2 AND content=$3 RETURNING id',[l.content,l.id,previous.get(l.id)])
   updated+=result.rows.length
  }
 })
 return updated
}