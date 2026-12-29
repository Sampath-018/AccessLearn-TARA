import {planActions} from './aira-actions.mjs'
import {listControls} from './aira-controls'
export const visible=e=>!!e?.getClientRects().length&&!e.closest('[hidden],[aria-hidden="true"],[inert]')&&getComputedStyle(e).visibility!=='hidden'
const clean=s=>String(s||'').replace(/\s+/g,' ').trim()
const norm=s=>clean(s).toLowerCase().replace(/[^\p{L}\p{N} ]/gu,'')
const main=()=>document.getElementById('main-content')
const label=e=>clean(e.getAttribute('aria-label')||e.labels?.[0]?.textContent||e.innerText||e.textContent||e.getAttribute('placeholder'))
export function pageLinks(role){
 const found=new Map()
 for(const e of main()?.querySelectorAll('a[href]')||[]){
  if(!visible(e))continue
  const u=new URL(e.href,location.href)
  if(u.origin!==location.origin||u.search||u.hash)continue
  const p=u.pathname
  if(!/^\/(?:|courses(?:\/[\da-f-]{36})?|about|accessibility|studio|login|register|student\/(?:dashboard|courses|lessons|quizzes|modules|results|progress|attendance|profile|accessibility)(?:\/[\da-f-]{36})?|admin\/(?:dashboard|courses|students|attendance|roster|reports|modules|lessons|quizzes|accessibility|performance|audits|research|comparison|profile)(?:\/[\da-f-]{36})?)$/i.test(p))continue
  if(p.startsWith('/student/')&&role!=='student'||p.startsWith('/admin/')&&role!=='admin')continue
  const name=label(e)
  if(name&&!found.has(p))found.set(p,{path:p,label:name})
 }
 return [...found.values()]
}
export function ordinalLinks(kind,role){
 const links=pageLinks(role),course=links.filter(x=>/^\/(?:student\/)?courses\/[\da-f-]{36}$/i.test(x.path)),lesson=links.filter(x=>/^\/student\/lessons\/[\da-f-]{36}$/i.test(x.path))
 const outline=[...main()?.querySelectorAll('.lesson-list a[href]')||[]].filter(visible).map(e=>new URL(e.href,location.href).pathname)
 const orderedLessons=outline.length?outline.map(p=>lesson.find(l=>l.path===p)).filter(Boolean):lesson
 return kind==='lesson'?orderedLessons:kind==='course'?course:course.length&& !/^\/student\/(?:courses|modules)\/[\da-f-]{36}$/i.test(location.pathname)?course:orderedLessons
}
export function resolveVisibleLink(name,role){
 const n=norm(name),links=pageLinks(role)
 const exact=links.filter(l=>norm(l.label)===n)
 const candidates=exact.length?exact:links.filter(l=>norm(l.label).includes(n))
 if(candidates.length!==1)throw Error(candidates.length?'Multiple visible links match. Say the full title.':'No matching safe link is visible on this page. Say "describe this page" to hear available actions.')
 return candidates[0]
}
export function pageReading(path){
 const root=main()
 if(!root)throw Error('The page is not ready.')
 const name=clean(root.querySelector('h1')?.innerText)||document.title
 const selection=window.getSelection()
 if(selection?.toString().trim()&&root.contains(selection.anchorNode)&&root.contains(selection.focusNode)&&!selection.anchorNode.parentElement?.closest('input,textarea,select,[contenteditable]'))return {path,title:name,text:selection.toString().trim()}
 // Read rendered content only, excluding hidden nodes and form values.
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
 const parts=[];let node,prior
 while(node=walker.nextNode()){
  const e=node.parentElement
  if(!e||!visible(e)||e.closest('input,textarea,select,script,style,svg,[contenteditable],video,audio')||(e.closest('details:not([open])')&&!e.closest('summary')))continue
  const words=clean(node.nodeValue)
  if(!words)continue
  const block=e.closest('h1,h2,h3,h4,h5,h6,p,li,td,th,button,label,article,section,div')
  parts.push((prior&&prior!==block?'\n':' ')+words);prior=block
 }
 const text=parts.join('').trim()
 if(!text)throw Error('No readable content is available on this page.')
 return {path,title:name,text}
}
export function describePage(path,role){
 const root=main(),title=clean(root?.querySelector('h1')?.innerText)||document.title
 const headings=[...root?.querySelectorAll('h2,h3')||[]].filter(visible).map(label).slice(0,14)
 const links=pageLinks(role).slice(0,16).map(x=>x.label)
 const controls=listControls(path).map(c=>c.label+(c.options?' ('+c.options.map(o=>o.label).join(', ')+')':''))
 const buttons=[...root?.querySelectorAll('button:not([disabled])')||[]].filter(visible).map(label).filter(Boolean).slice(0,12)
 return [title+'.',headings.length?'Headings: '+headings.join('; ')+'.':'',links.length?'Links: '+links.join('; ')+'.':'',controls.length?'Voice controls: '+controls.join('; ')+'.':'',buttons.length?'Other visible buttons (manual unless registered): '+buttons.join('; ')+'.':''].filter(Boolean).join(' ')
}
export function focusField(direction){
 const fields=[...main()?.querySelectorAll('input:not([type=hidden]):not([type=password]),select,textarea')||[]].filter(e=>visible(e)&&!e.disabled&&!e.readOnly&&!e.closest('[contenteditable]'))
 if(!fields.length)throw Error('No supported editable fields on this page.')
 const current=fields.indexOf(document.activeElement)
 const index=direction==='previous'?(current<0?fields.length-1:Math.max(0,current-1)):Math.min(fields.length-1,current+1)
 fields[index].focus()
 if(document.activeElement!==fields[index])throw Error('Field focus could not be verified.')
 return 'Focused '+(label(fields[index])||'field '+(index+1))+'.'
}
export function resolveField(path,name){
 const n=norm(name),fields=listControls(path).filter(c=>c.kind==='text'||c.kind==='select')
 const exact=fields.filter(c=>[c.label,...(c.aliases||[])].some(l=>norm(l)===n))
 if(exact.length!==1)throw Error('No unique approved field named '+name+'. Say "fill out this form" to hear available fields.')
 return exact[0]
}
export function resolveOption(path,name){
 const n=norm(name),options=listControls(path).flatMap(c=>(c.options||[]).filter(o=>norm(o.label)===n||norm(o.value)===n).map(o=>({id:c.id,value:o.value})))
 if(options.length!==1)throw Error('No unique approved option named '+name+'.')
 return options[0]
}
export function readingChunks(text,max=850){
 const chunks=[];let rest=text.trim()
 while(rest.length>max){let i=rest.lastIndexOf('\n',max);if(i<max*.4)i=rest.lastIndexOf(' ',max);if(i<1)i=max;chunks.push(rest.slice(0,i).trim());rest=rest.slice(i).trim()}
 if(rest)chunks.push(rest)
 return chunks
}

// A model receives only descriptions of these pre-built, non-destructive actions.
// Its response is an index, not code or a route. The user confirms any inference.
export function intentChoices(role){
 const texts=['Open Home','Open Courses','Open Accessibility Settings','Open About','Open Code Studio','Go back','Describe this page','Read this page','Increase font size','Decrease font size','Enable high contrast','Disable high contrast','Enable dark mode','Enable light mode','Increase text spacing','Decrease text spacing','Scroll down','Scroll up','Undo accessibility change']
 if(role)texts.push('Open Dashboard','Open my profile','Open attendance')
 if(role==='student')texts.push('Open my courses','Open Lessons','Open Quizzes','Open Results','Open Progress','Next lesson','Previous lesson')
 if(role==='admin')texts.push('Open Students','Open Course management','Open Reports','Open Roster','Open Audit history')
 const choices=texts.map(label=>({label,plan:planActions(label,role,{voice:true})})).filter(x=>x.plan?.actions?.every(a=>['route','preference','step','toggle','undo','scroll','back','readPage','describePage','lessonMove'].includes(a.type))&&!x.plan.confirm)
 // Exclude admin record labels and all form data from the cloud manifest.
 if(role!=='admin')for(const item of pageLinks(role).filter(x=>/^\/(?:student\/)?courses\/[\da-f-]{36}$/i.test(x.path)||/^\/student\/lessons\/[\da-f-]{36}$/i.test(x.path)).slice(0,20)){
  choices.push({label:('Open visible item: '+item.label).slice(0,180),plan:{actions:[{type:'openVisible',label:item.label}],confirm:false}})
 }
 return choices.slice(0,64)
}
export function likelyAppIntent(text){
 if(/\b(?:explain|define|summarize|definition|meaning|tell me about)\b/i.test(text))return false
 // Do not spend a second LLM request on ordinary requests to show an
 // example, make a program, or tell a story. Exact registered controls
 // still get first priority in the action controller.
 if(/\b(?:show (?:me )?(?:how|an? example|some examples|a program|a code|code)|make (?:me )?(?:a |an )?(?:program|story|poem|joke|example)|read (?:me )?(?:a story|a poem)|how (?:do|can|should|to)|what (?:is|are))\b/i.test(text))return false
 const appTarget=/\b(?:accesslearn|page|section|course|courses|lesson|dashboard|profile|accessibility|settings|contrast|theme|font|text size|spacing|menu|button|tab|form|field|quiz|studio|progress|result|attendance|home|screen|link|option|back|scroll)\b/i
 if(/\b(?:show|make|read|increase|decrease|switch|turn on|turn off|enable|disable)\b/i.test(text)&&!appTarget.test(text)&&!/[\u0c00-\u0c7f]/.test(text)&&!/\b(?:cheyyi|cheyi|vellu|penchu|tagginchu|vinipinchu)\b/i.test(text))return false
 return /(?:\b(?:open|click|navigate|take me|go to|go back|return to|turn on|turn off|enable|disable|increase|decrease|make|read|scroll|show|switch|want to see|let me see|can you take|could you take)\b|చదువు|తెరువు|పెంచు|తగ్గించు|చూపించు|\b(?:cheyyi|cheyi|vellu|penchu|tagginchu|vinipinchu)\b)/i.test(text)&&!/^\s*(?:how|why|what|explain|tell me about|do not|don't|never|ఎలా|ఎందుకు)\b/i.test(text)
}
