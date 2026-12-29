import {store,setPreferences,refreshLearning,signOut,announce,sessionChanged} from '../store'
import {api} from '../services/api'
import {createActionController} from './aira-actions.mjs'
import {pageReading,describePage,ordinalLinks,resolveVisibleLink,focusField,resolveField,resolveOption} from './tara-context'
import {performControl,waitForAira,listControls} from './aira-controls'
const matchId=(path,re)=>path.match(re)?.[1]
const courseId=path=>matchId(path,/^\/(?:student\/|admin\/)?courses\/([\da-f-]{36})$/i)
const lessonId=path=>matchId(path,/^\/student\/lessons\/([\da-f-]{36})$/i)
const names=s=>String(s).normalize('NFKC').toLowerCase().trim()
export function createAiraRuntime({path,navigate}){
 const trail=[path()];let backTarget=null
 function observePath(p){if(p===trail.at(-1))return;if(p===backTarget){backTarget=null;return}trail.push(p);if(trail.length>40)trail.shift()}
 async function go(target,signal){
  signal?.throwIfAborted()
  if(path()!==target){navigate(target);await waitForAira(()=>path()===target,signal)}
 }
 const role=()=>store.getState().auth.user?.role
 function student(){if(role()!=='student')throw new Error('This action requires a signed-in student.')}
 async function learning(signal){
  student();signal?.throwIfAborted()
  const state=await store.dispatch(refreshLearning()).unwrap()
  signal?.throwIfAborted();return state
 }
 const adapter={
  preferences:()=>store.getState().accessibility,
  setPreferences:p=>store.dispatch(setPreferences(p)),
  navigate:go,
  async verifyPreferences(p,signal){
   // Redux alone is not enough: wait for RouteEffects to apply the real page styles.
   await waitForAira(()=>{
    const root=document.documentElement,style=root.style
    return Math.abs(parseFloat(style.fontSize)-16*p.fontScale)<.001 &&
     Number(style.getPropertyValue('--line-height'))===p.lineSpacing &&
     parseFloat(style.getPropertyValue('--letter-spacing'))===p.letterSpacing &&
     parseFloat(style.getPropertyValue('--word-space'))===p.wordSpacing &&
     root.classList.contains('dark-mode')===p.darkMode &&
     root.classList.contains('high-contrast')===p.highContrast &&
     root.classList.contains('enhanced-focus')===p.enhancedFocus
   },signal)
  },
  async savePreferences(signal){
   if(!role())throw new Error('Sign in to save preferences to your account.')
   const body=store.getState().accessibility
   await api('/preferences',{method:'PUT',body,signal})
   const {preferences}=await api('/preferences',{signal})
   if(!Object.keys(body).every(k=>body[k]===preferences[k]))throw new Error('Saved preferences could not be verified.')
  },
  async loadPreferences(signal){
   if(!role())throw new Error('Sign in to load account preferences.')
   return (await api('/preferences',{signal})).preferences
  },
  async perform(a,signal){
   if(a.type==='section'){
    const headings=[...document.querySelectorAll('#main-content h2,#main-content h3')].filter(h=>h.getClientRects().length&&!h.closest('[inert],[hidden],[aria-hidden=true]'))
    const target=(a.direction===1?headings:headings.reverse()).find(h=>a.direction*(h.getBoundingClientRect().top-90)>12)
    if(!target)throw Error('No more sections in that direction.')
    target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'})
    if(document.activeElement!==target)throw Error('Section focus unavailable.')
    return 'Section: '+target.innerText
   }
   if(a.type==='back'){
    if(trail.length<2)throw Error('No earlier AccessLearn page in this session.')
    trail.pop();backTarget=trail.at(-1);await go(backTarget,signal);backTarget=null;return 'Returned to the previous page.'
   }
   if(a.type==='describePage')return describePage(path(),role())
   if(a.type==='readPage'||a.type==='resumeReading'){
    await waitForAira(()=>document.querySelector('#main-content h1'),signal);const reading=pageReading(path());return {message:'Reading '+reading.title+'.',reading}
   }
   if(a.type==='openVisible'){
    const toggles=listControls(path()).filter(c=>c.kind==='toggle'&&c.label.toLowerCase()===a.label.toLowerCase());if(toggles.length===1)return performControl(toggles[0].id,!toggles[0].value(),path(),signal)
    const target=resolveVisibleLink(a.label,role());await go(target.path,signal);return 'Opened '+target.label+'.'
   }
   if(a.type==='ordinal'){
    await waitForAira(()=>document.querySelector('#main-content h1'),signal)
    const items=ordinalLinks(a.kind,role()),target=items[a.index-1]
    if(!target)throw Error('There are only '+items.length+' matching visible items. Open the courses or lessons list first.')
    await go(target.path,signal)
    await waitForAira(()=>document.querySelector('#main-content h1')?.innerText.trim()===target.label,signal)
    if(a.read){return {message:'Opened '+target.label+'.',reading:pageReading(path())}}
    return 'Opened '+target.label+'.'
   }
   if(a.type==='focusField')return focusField(a.direction)
   if(a.type==='formGuide'){
    const fields=listControls(path()).filter(c=>c.kind==='text'||c.kind==='select')
    if(!fields.length)throw Error('This page has no approved voice-editable fields.')
    return 'Available fields: '+fields.map(c=>c.label+(c.options?' ('+c.options.map(o=>o.label).join(', ')+')':'')).join('; ')+'. Say "fill field name with value" or "select option".'
   }
   if(a.type==='fieldValue'){
    const field=resolveField(path(),a.label)
    const value=field.options?field.options.find(o=>o.label.toLowerCase()===a.value.toLowerCase()||o.value.toLowerCase()===a.value.toLowerCase())?.value:a.value
    if(value===undefined)throw Error('That option is not available.')
    return performControl(field.id,value,path(),signal)
   }
   if(a.type==='selectOption'){
    const option=resolveOption(path(),a.label);return performControl(option.id,option.value,path(),signal)
   }
   if(a.type==='submitForm'){
    if(!/^\/(student|admin)\/profile$/.test(path())||!role())throw Error('No approved form submission is available here. Quiz submission uses "submit quiz".')
    const field=listControls(path()).find(c=>c.id==='profile.name')
    if(!field||field.value()!==a.value)throw Error('The form changed after confirmation. Review and submit again.')
    return adapter.perform({type:'profileName',value:a.value},signal)
   }
   if(a.type==='control'){
    if(a.path)await go(a.path,signal)
    return performControl(a.id,a.value,path(),signal)
   }
   if(a.type==='clearFilters'){
    await go('/courses',signal)
    for(const id of ['catalogue.query','catalogue.level','catalogue.sort'])await performControl(id,'',path(),signal)
    return 'Course filters cleared.'
   }
   if(a.type==='courseTitle'){
    const {courses}=await api('/courses',{signal})
    const exact=courses.filter(c=>names(c.title)===a.title)
    const matches=exact.length?exact:courses.filter(c=>names(c.title).includes(a.title))
    if(matches.length!==1)throw new Error(matches.length?'Several courses match. Say the complete course title.':'No published course matches that title.')
    await go('/courses/'+matches[0].id,signal)
    return 'Opened '+matches[0].title+'.'
   }
   if(a.type==='enroll'){
    student();const id=courseId(path())
    if(!id)throw new Error('Open the course you want to enroll in first.')
    const {course}=await api('/courses/'+id,{signal})
    const before=await learning(signal)
    if(before.courses.some(c=>c.id===id))return 'You are already enrolled in '+course.title+'.'
    if(course.assigned_only)throw new Error('An administrator must assign this course.')
    await api('/courses/'+id+'/enroll',{method:'POST',body:{},signal})
    const after=await learning(signal)
    if(!after.courses.some(c=>c.id===id))throw new Error('Enrollment could not be verified.')
    await go('/student/courses/'+id,signal)
    return 'Enrollment in '+course.title+' verified.'
   }
   if(a.type==='lessonProgress'){
    student();const id=lessonId(path())
    if(!id)throw new Error('Open a lesson first.')
    const before=await learning(signal)
    if(!before.courses.some(c=>c.lessons.some(l=>l.id===id)))throw new Error('This lesson is not part of your enrolled courses.')
    if(before.completed.includes(id)!==a.value)await api('/lessons/'+id+'/progress',{method:'PUT',body:{completed:a.value},signal})
    const after=await learning(signal)
    if(after.completed.includes(id)!==a.value)throw new Error('Lesson progress could not be verified.')
    return a.value?'Lesson marked complete. Progress saved.':'Lesson marked incomplete. Progress saved.'
   }
   if(['lessonMove','resumeLesson','backCourse','openQuiz'].includes(a.type)){
    const data=await learning(signal),id=lessonId(path()),cid=courseId(path())
    const course=data.courses.find(c=>c.id===cid||c.lessons.some(l=>l.id===id))
    if(!course)throw new Error('Open an enrolled course or lesson first.')
    const i=course.lessons.findIndex(l=>l.id===id)
    if(a.type==='backCourse'){await go('/student/courses/'+course.id,signal);return 'Opened '+course.title+'.'}
    if(a.type==='openQuiz'){
     const quiz=i>=0?course.quizzes.find(q=>q.module_id===course.lessons[i].module_id):course.quizzes.length===1?course.quizzes[0]:null
     if(!quiz)throw new Error('Open a lesson with a module quiz or choose a quiz from the Quizzes page.')
     await go('/student/quizzes/'+quiz.id,signal);return 'Opened '+quiz.title+'.'
    }
    const target=a.type==='resumeLesson'?course.lessons.find(l=>!l.completed):i>=0?course.lessons[i+a.direction]:null
    if(!target)throw new Error('No matching lesson is available.')
    await go('/student/lessons/'+target.id,signal);return 'Opened '+target.title+'.'
   }
   if(a.type==='scroll'){
    const top=window.scrollY,max=Math.max(0,document.documentElement.scrollHeight-window.innerHeight)
    const goal=a.direction==='top'?0:a.direction==='bottom'?max:Math.min(max,Math.max(0,top+(a.direction==='down'?1:-1)*window.innerHeight*.8))
    window.scrollTo({top:goal,behavior:'instant'})
    await waitForAira(()=>Math.abs(window.scrollY-goal)<3,signal)
    return 'Page scrolled '+a.direction+'.'
   }
   if(a.type==='profileName'){
    if(!role())throw new Error('Sign in to edit your profile.')
    const name=a.value.trim()
    if(name.length<2||name.length>100)throw new Error('Enter a name between 2 and 100 characters.')
    const {user}=await api('/profile',{method:'PATCH',body:{name},signal})
    const verified=(await api('/auth/me',{signal})).user
    if(!verified||verified.id!==user.id||verified.name!==name)throw new Error('The profile change could not be verified.')
    store.dispatch(sessionChanged(verified))
    await go('/'+verified.role+'/profile',signal)
    return 'Your profile name has been updated and verified.'
   }
   if(a.type==='signOut'){
    if(!role())throw new Error('You are already signed out.')
    await signOut()
    if(role())throw new Error('Sign out could not be verified.')
    navigate('/login');store.dispatch(announce('Signed out.'))
    return 'Signed out.'
   }
   throw new Error('This action is not registered.')
  }
 }
 const controller=createActionController(adapter)
 return {...controller,observePath,canResolve(action){try{if(listControls(path()).filter(c=>c.kind==="toggle"&&c.label.toLowerCase()===action.label.toLowerCase()).length===1)return true;resolveVisibleLink(action.label,role());return true}catch{return false}},preparePlan(plan){if(plan?.actions?.some(a=>a.type==="submitForm")){if(plan.actions.length!==1)return {error:"Review the filled form, then submit it separately."};const field=listControls(path()).find(c=>c.id==="profile.name");if(!field)return {error:"No approved form submission is available on this page."};return {...plan,actions:plan.actions.map(a=>({...a,value:field.value()}))}}return plan}}
}
