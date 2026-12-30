// Sample teaching material, not an accredited curriculum.
export const sid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
export {defaultPreferences} from './preferences.mjs'
import { programmingMaterial } from './programming-content.mjs'
import { programmingMaterialV1 } from './programming-content-v1.mjs'
export const legacySampleCourseIds = [1,2,3].map(sid)
const toCourses = material=>material.map(([title,description,level,modules],index)=>{
 const ci=index+3 // Never reuse old course, lesson or quiz IDs.
 return {
 id:sid(ci+1),title,description,level,published:true,
 modules:modules.map(([mt,lessons,prompt,options,correct],mi)=>({
  id:sid(100+ci*10+mi),title:mt,position:mi+1,
  lessons:lessons.map(([lt,content],li)=>({id:sid(1000+ci*100+mi*10+li),title:lt,content,transcript:'',video_url:'',captions_url:'',position:li+1})),
  quiz:{id:sid(2000+ci*10+mi),title:mt+' — knowledge check',pass_percent:50,questions:[
   {id:sid(3000+ci*10+mi),prompt,options:options.map((text,oi)=>({id:sid(4000+ci*100+mi*10+oi),text,is_correct:oi===correct}))}
  ]}
 }))
 }
})
export const sampleCourses=toCourses(programmingMaterial)
export const previousProgrammingCourses=toCourses(programmingMaterialV1)
export function publicCourse(c) {
 return {...c,lessons_count:c.modules.reduce((n,m)=>n+m.lessons.length,0),modules:c.modules.map(m=>({...m,lessons:m.lessons.map(({id,title,position})=>({id,title,position})),quiz:m.quiz?{id:m.quiz.id,title:m.quiz.title,pass_percent:m.quiz.pass_percent}:null}))}
}
