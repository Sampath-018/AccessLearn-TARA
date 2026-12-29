const clean = text => text.toLowerCase().normalize('NFKC').replace(/[.,!?;:]/g, ' ').replace(/\s+/g, ' ').trim()
const pages = [
 ['courses','Courses','/courses',/^(?:all |available |browse |explore |the )?(?:courses|course catalogue|course catalog)(?: section| page| list)?$/],
 ['enrolled','My enrolled courses','/student/courses',/^(?:my (?:enrolled )?courses|(?:my )?enrol(?:l)?ed courses|courses i (?:am enrolled in|enrolled in|have enrolled in)|my learning)(?: section| page)?$/,'student'],
 ['home','Home','/',/^(?:the )?(?:home(?: ?page)?|main page|landing page)$/],
 ['settings','Accessibility Settings','/accessibility',/^(?:my |the )?(?:accessibility settings|accessibility preferences|accessibility|preferences)(?: page| section)?$/],
 ['dashboard','Dashboard','dashboard',/^(?:my |the )?(?:dashboard|overview|workspace)(?: page| section)?$/,'account'],
 ['profile','Profile','profile',/^(?:my |the )?(?:profile|account(?: settings)?)(?: page| section)?$/,'account'],
 ['attendance','Attendance','attendance',/^(?:my |the )?attendance(?: page| section| records)?$/,'account'],
 ['quizzes','Quizzes','quizzes',/^(?:my |the )?(?:quizzes|tests(?: and quizzes)?)(?: page| section)?$/,'account'],
 ['lessons','Lessons','lessons',/^(?:my |the )?lessons(?: page| section)?$/,'account'],
 ['results','Results','/student/results',/^(?:my |the )?(?:results|quiz results)(?: page| section)?$/,'student'],
 ['progress','Progress','/student/progress',/^(?:my |the )?(?:progress|learning progress)(?: page| section)?$/,'student'],
 ['login','Sign in','/login',/^(?:sign in|log in|login)(?: page)?$/],
 ['studio','Code Studio','/studio',/^(?:the )?(?:code studio|studio)(?: page| section)?$/],
 ['manage','Course management','/admin/courses',/^(?:the )?(?:manage courses|course management|admin courses)(?: page| section)?$/,'admin'],
 ['students','Students','/admin/students',/^(?:the )?students(?: page| section)?$/,'admin'],
 ['roster','Enrolments','/admin/roster',/^(?:the )?(?:enrolments|enrollments|roster)(?: page| section)?$/,'admin'],
 ['reports','Reports','/admin/reports',/^(?:the )?reports(?: page| section)?$/,'admin'],
 ['audits','Accessibility audits','/admin/accessibility',/^(?:the )?accessibility audits(?: page| section)?$/,'admin'],
 ['register','Create account','/register',/^(?:register|sign up|create an account|registration)(?: page)?$/],
 ['modules','Modules','/admin/modules',/^(?:the )?modules(?: page| section)?$/,'admin'],
 ['performance','Performance research','/admin/performance',/^(?:the )?(?:performance|performance research)(?: page| section)?$/,'admin'],
 ['history','Audit history','/admin/audits',/^(?:the )?audit history(?: page| section)?$/,'admin'],
 ['research','Research bundles','/admin/research',/^(?:the )?(?:research|research bundles)(?: page| section)?$/,'admin'],
 ['comparison','Research comparison','/admin/comparison',/^(?:the )?(?:comparison|research comparison)(?: page| section)?$/,'admin'],
 ['about','About','/about',/^(?:the )?about(?: us| page| section)?$/],
]
// Only explicit requests or unambiguous workspace shortcuts become actions.
// No model-generated URL is ever accepted.
export function navigationIntent(text, role, {voice=false}={}){
 if(typeof text!=='string')return null
 let q=clean(text).replace(/^(?:hey |hi |hello )?(?:tara|తారా|aira)\s+/,'').replace(/^(?:please |(?:can|could|would|will) you\s+)+/,'').replace(/\s+(?:please|for me|thanks|thank you)$/,'')
 if(/^(?:how|why|what|when|where|explain|define|tell me about|do not|don't|dont|never)\b/.test(q))return null
 const verb=q.match(/^(?:open(?: up)?|go(?: back)? to|navigate to|take me (?:back )?to|bring me to|show(?: me)?|display|visit|switch to|head to|return to|launch)\s+/)
 if(verb)q=q.slice(verb[0].length)
 q=q.replace(/^the\s+/,'')
 const page=pages.find(([, , , pattern])=>pattern.test(q))
 if(!page)return verb&&(/^(?:open|go|navigate|take|bring|visit|switch|head|return|launch)/.test(verb[0])||/\b(?:page|section|dashboard|profile)\b/.test(q))?{error:'I cannot find that section. Try Courses, Home, Accessibility Settings, Dashboard or Profile.'}:null
 const [id,label,route,,access]=page
 // Avoid treating a typed academic topic like "accessibility" as a navigation request.
 if(!verb&&!voice&&!/^(?:my |explore courses|sign in|log in|login|manage courses)/.test(q))return null
 if(access&&!role)return {error:'Sign in to open '+label+'.',path:'/login',label:'Sign in',login:true}
 if(access&&access!=='account'&&access!==role)return {error:label+' is available to '+access+' accounts.'}
 const path=id==='settings'&&role==='student'?'/student/accessibility':route.startsWith('/')?route:'/'+role+'/'+route
 return {path,label}
}
