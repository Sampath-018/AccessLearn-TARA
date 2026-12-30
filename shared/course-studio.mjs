import { programLanguages } from './studio.mjs'

const courseIds = Object.freeze(Object.fromEntries(Object.keys(programLanguages).map((language,index)=>['00000000-0000-4000-8000-'+String(index+4).padStart(12,'0'),language])))
export function courseLanguage(courseId) { return courseIds[courseId] || null }
export function courseStudioPath(courseId, lessonId) {
  const language = courseLanguage(courseId)
  if (!language) return '/studio'
  const lessonNumber = Number(lessonId?.slice(-12)) - (1000 + (Number(courseId.slice(-12))-1)*100)
  const sample = ({0:0,1:2,10:3,11:4,20:6,21:7})[lessonNumber]
  return '/studio?language='+language+(sample===undefined?'':'&sample='+sample)
}
