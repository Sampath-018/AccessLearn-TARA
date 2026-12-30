// Disable TARA across the student assessment catalogue and attempt routes.
// Normal keyboard, form and accessibility controls remain available.
export function isAssessmentPath(pathname){
 let path=String(pathname||'')
 try{path=decodeURIComponent(path)}catch{}
 return /^\/student\/(?:quizzes|tests|exams)(?:\/|$)/i.test(path)
}
