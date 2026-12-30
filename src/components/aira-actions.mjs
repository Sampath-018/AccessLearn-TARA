import {defaultPreferences} from '../../shared/preferences.mjs'
import {accessibilityPresets,preferenceValues,preferenceValue,stepPreference} from '../../shared/accessibility-controls.mjs'
import {canonicalLocalCommand} from '../../shared/tara-language.mjs'
import {navigationIntent} from './aira-navigation.mjs'
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\x60\u2018\u2019]/g,"'").replace(/\b(high|read)[\u2010\u2011\u2013\u2014-](contrast|aloud)\b/g,'$1 $2').replace(/[.!?;:]+$/,'').replace(/\s+/g,' ').trim()
const prefix=s=>normalize(s).replace(/^(?:(?:(?:hey|hi|hello|okay|ok)[, ]+)?(?:tara|తారా|aira|ira|t\.a\.r\.a\.?|a\.i\.r\.a\.?)[,.: ]+|please[, ]+|(?:can|could|would|will) you\s+|now[, ]+|then[, ]+)+/,'').replace(/\s+(?:please|for me|thanks|thank you)[,.]?$/,'').replace(/\s+(?:in|on|inside|within) (?:the )?(?:accesslearn(?: app| application| website)?|this (?:app|application|website))$/,'').replace(/,\s*$/,'').trim()
const toggleAliases={
 darkMode:['dark mode','dark theme','dark appearance'],highContrast:['high contrast','high contrast mode','high contrast theme','more visible color theme','more visible colour theme'],
 reducedMotion:['reduce motion','reduced motion','less motion'],enhancedFocus:['enhanced focus','enhanced focus outline','focus outline','keyboard focus'],
 captionsEnabled:['captions','subtitles','captions and transcripts','available captions and transcripts'],boldText:['bold text','bolder text'],
 underlineLinks:['underline links','underlined links'],highlightLinks:['highlight links','highlight text links'],largeControls:['large controls','larger controls','large buttons'],
 largeCursor:['large cursor','larger cursor','large pointer','larger pointer'],reduceTransparency:['reduce transparency','reduced transparency','solid backgrounds'],
 simpleView:['simple view','simplified layout','simplified view'],pauseDecorations:['pause decorations','pause background animations','background animation pause'],
 showShortcuts:['skip link','show shortcuts','show skip link at the top'],openTranscripts:['expand transcripts','lesson transcripts','always expand lesson transcripts','open transcripts'],
 paragraphSpacing:['paragraph spacing','extra paragraph spacing'],monochrome:['monochrome','grayscale','greyscale','grayscale colours','grayscale colors']
}
const choiceAliases={
 typeface:['reading font','font','font family','typeface'],lineSpacing:['line spacing','line height','spacing','text spacing'],letterSpacing:['letter spacing','character spacing'],
 wordSpacing:['word spacing'],measure:['lesson text width','text width','reading width'],tint:['page tint','page color','page colour','background tint'],
 accent:['action colour','action color','accent','accent color','accent colour'],readingGuide:['reading guide'],voiceRate:['read aloud speed','read-aloud speed','speech speed','voice speed','reading speed']
}
const labels={...Object.fromEntries(Object.entries(toggleAliases).map(([k,a])=>[k,a[0]])),...Object.fromEntries(Object.entries(choiceAliases).map(([k,a])=>[k,a[0]])),fontScale:'text size'}
const aliases={'dm sans':'standard','device font':'system','monospace':'mono','daylight':'default','warm paper':'warm','cool mist':'cool','follow with a line':'line','dim surrounding text':'spotlight','soft sage':'sage','default':'standard'}
const pref=(key,value)=>({type:'preference',key,value})
const step=(key,delta)=>({type:'step',key,delta})
const control=(id,value,path)=>({type:'control',id,value,path})
const route=path=>({type:'route',path,label:path==='/courses'?'Courses':path})
const findAlias=(map,value)=>Object.keys(map).find(key=>map[key].includes(value))
const countWords={once:1,twice:2,thrice:3,one:1,two:2,three:3,four:4,five:5}
function repetitions(s){
 const m=s.match(/\s+(once|twice|thrice|\d+\s*(?:times|steps)?|(?:one|two|three|four|five)\s+(?:times|steps))$/)
 if(!m)return [s,1]
 const v=m[1].split(' ')[0]
 return [s.slice(0,m.index),Math.max(1,Math.min(10,countWords[v]||Number(v)||1))]
}
function parseClause(raw,role,{voice=false}={}){
 let q=canonicalLocalCommand(prefix(raw))
 if(!q||/^(?:what|why|how|when|where|explain|define|tell me about|do not|don't|dont|never)\b/.test(q))return null
 q=q.replace(/^(?:help me (?:find|locate)|find|locate) (my (?:enrolled )?courses|my dashboard|my profile|accessibility settings)$/,'show $1')
 q=q.replace(/^(?:turn|switch) (.+) (on|off)$/,'turn $2 $1').replace(/^(increase|decrease|raise|lower|reduce) my /,'$1 ').replace(/\s+(?:a bit|a little|slightly)$/,'')
 if(/^(?:undo|undo last (?:change|action)|undo (?:my |last )?accessibility (?:change|settings))$/.test(q))return {type:'undo'}
 if(/^(?:reset|restore|revert)(?: my| the)? (?:accessibility settings|accessibility preferences|preferences|defaults|default settings)$/.test(q))return {type:'reset',confirm:true}
 if(/^(?:save|save my|save the) (?:accessibility settings|accessibility preferences|preferences)(?: to (?:my )?account)?$/.test(q)||q==='save to account')return {type:'savePreferences',confirm:true}
 if(/^(?:load|restore) (?:my )?saved (?:accessibility )?preferences$/.test(q))return {type:'loadPreferences',confirm:true}
 const preset=q.match(/^(?:apply|enable|use|switch to) (?:the )?(comfortable reading|low vision|quiet focus|keyboard navigation)(?: preset| mode)?$/)
 if(preset)return {type:'preset',name:preset[1],confirm:true}
 if(/^(?:the )?text is too small$|^(?:make (?:everything|the text|text|the font|font|font size|text size) (?:bigger|larger)|i (?:can not|cannot|can't) read (?:the )?text properly)$/.test(q))return step('fontScale',1)
 if(/^(?:(?:the|this) )?screen is difficult to see$|^i (?:can't|cannot) see (?:the )?screen(?: clearly)?$/.test(q))return {...pref('highContrast',true),confirm:true}
 if(/^(?:turn on|enable|activate) screen reader(?: support)?$/.test(q))return {type:'screenSupport'}
 if(/^(?:enable|turn on|activate|use|switch to) (?:light mode|light theme)$/.test(q))return pref('darkMode',false)
 if(/^(?:disable|turn off|deactivate) (?:light mode|light theme)$/.test(q))return pref('darkMode',true)
 const toggle=q.match(/^(enable|disable|turn on|turn off|activate|deactivate|switch on|switch off|check|uncheck|toggle|use) (?:(?:the|a) )?(.+)$/)
 if(toggle){
  const key=findAlias(toggleAliases,toggle[2])
  if(key)return toggle[1]==='toggle'?{type:'toggle',key}:pref(key,!/^(disable|turn off|deactivate|switch off|uncheck)$/.test(toggle[1]))
 }
 const size=q.match(/^(?:set|change) (?:the )?(?:font|text) size (?:to |at )?(\d{2,3})(?:\s*(?:%|percent))?$/)
 if(size){const value=Number(size[1])/100;return preferenceValue('fontScale',value)?pref('fontScale',value):{type:'error',message:'Text size must be 100% to 200% in 10% steps.'}}
 const [withoutCount,times]=repetitions(q)
 const change=withoutCount.match(/^(increase|decrease|raise|lower|enlarge|reduce) (?:(?:the|a) )?(.+)$/)
 if(change){
  const key=/^(?:font|text)(?: size)?$|^(?:size|zoom)$/.test(change[2])?'fontScale':findAlias(choiceAliases,change[2])
  if(key&&typeof preferenceValues[key]?.[0]==='number')return step(key,(/^(increase|raise|enlarge)$/.test(change[1])?1:-1)*times)
 }
 if(/^(?:make (?:the )?(?:text|font|everything|font size|text size) smaller|text is too large)$/.test(q))return step('fontScale',-1)
 const choose=q.match(/^(?:set|change|switch) (?:the )?(.+?) to (.+)$/)
 if(choose){
  const key=findAlias(choiceAliases,choose[1]);let value=choose[2].replace(/(?:\s*(?:times|x))$/,'')
  if(key){
   if(typeof preferenceValues[key][0]==='number')value=Number(value)
   else if(value==='default'&&key==='tint')value='default'
   else value=aliases[value]||value
   return preferenceValue(key,value)?pref(key,value):{type:'error',message:'Choose a supported '+labels[key]+': '+preferenceValues[key].join(', ')+'.'}
  }
 }
 if(/^(?:open|show|expand) (?:(?:main|navigation) )?menu$/.test(q))return control('main.menu',true)
 if(/^(?:close|hide|collapse) (?:(?:main|navigation) )?menu$/.test(q))return control('main.menu',false)
 if(/^(?:open|show|expand) workspace menu$/.test(q))return control('workspace.menu',true)
 if(/^(?:close|hide|collapse) workspace menu$/.test(q))return control('workspace.menu',false)
 const search=q.match(/^(?:search(?: for)?|find) (?:courses?(?: for| about| matching)?|course catalogue)\s+(.+)$/)
 if(search)return control('catalogue.query',search[1],'/courses')
 if(/^(?:clear|reset) (?:course |catalogue )?filters$/.test(q))return {type:'clearFilters'}
 const level=q.match(/^(?:show|filter|select) (?:only )?(beginner|intermediate|advanced|all levels)(?: level)?(?: courses)?$/)
 if(level)return control('catalogue.level',level[1]==='all levels'?'':level[1][0].toUpperCase()+level[1].slice(1),'/courses')
 if(/^(?:sort courses (?:alphabetically|by title|a to z)|sort by title)$/.test(q))return control('catalogue.sort','alphabetical','/courses')
 if(/^(?:sort courses by (?:fewest lessons|length)|sort by fewest lessons)$/.test(q))return control('catalogue.sort','short','/courses')
 if(/^(?:sort courses (?:by )?default(?: order)?|reset course sort)$/.test(q))return control('catalogue.sort','','/courses')
 const adminSearch=q.match(/^(?:find|search) (students|managed courses)(?: for)? (.+)$/)
 if(adminSearch)return role==='admin'?control(adminSearch[1]==='students'?'admin.students.query':'admin.courses.query',adminSearch[2],adminSearch[1]==='students'?'/admin/students':'/admin/courses'):{type:'error',message:'Administrator access is required.'}
 const accountStatus=q.match(/^(?:show|filter) (active|suspended|all) (?:student )?accounts$/)
 if(accountStatus)return role==='admin'?control('admin.students.mode',accountStatus[1]==='all'?'':accountStatus[1],'/admin/students'):{type:'error',message:'Administrator access is required.'}
 const publication=q.match(/^(?:show|filter) (published|draft|all) (?:managed )?courses$/)
 if(publication&&role==='admin')return control('admin.courses.visibility',publication[1]==='all'?'':publication[1],'/admin/courses')
 const rosterSearch=q.match(/^(?:search|find) roster(?: for)? (.+)$/)
 if(rosterSearch&&role==='admin')return control('roster.query',rosterSearch[1],'/admin/roster')
 const rosterView=q.match(/^(?:show|filter) (enrolled|not enrolled|all) (?:roster|roster students)$/)
 if(rosterView&&role==='admin')return control('roster.view',rosterView[1]==='not enrolled'?'available':rosterView[1],'/admin/roster')
 const studioLayout=q.match(/^(?:show|switch to|open) (?:studio )?(editor|preview|split)(?: layout| view)?$/)
 if(studioLayout)return control('studio.layout',studioLayout[1],'/studio')
 if(/^(?:open|show) (?:studio )?(?:file )?explorer$/.test(q))return control('studio.explorer',true,'/studio')
 if(/^(?:close|hide) (?:studio )?(?:file )?explorer$/.test(q))return control('studio.explorer',false,'/studio')
 const research=q.match(/^(?:filter|search) (research|comparison) (?:by |for )?(.+)$/)
 if(research&&role==='admin')return control(research[1]==='research'?'research.filter':'research.comparison',research[2],research[1]==='research'?'/admin/performance':'/admin/comparison')
 if(/^(?:enroll|enrol)(?: me)? in (?:this|the current) course$/.test(q))return {type:'enroll',confirm:true}
 if(/^(?:navigate to|go to|move to|read) (?:the )?(next|previous) section$/.test(q))return {type:'section',direction:q.includes('next')?1:-1}
 const ordinal=q.match(/^(open|show|read|go to|select) (?:the )?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th)?)(?: (course|lesson|one|item))?(?: aloud)?$/)
 if(ordinal){const index=['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'].indexOf(ordinal[2])+1||parseInt(ordinal[2]);return {type:'ordinal',index,kind:ordinal[3],read:ordinal[1]==='read'}}
 if(/^(?:go back|back|return to (?:where i was|the previous page)|previous page)$/.test(q))return {type:'back'}
 if(/^(?:read(?: aloud)? (?:this|this page|the page|the content|this content|my course details|the current course|course details|lesson|this lesson|everything|selected text|the selected text)|read the (?:whole|entire) page|read page)(?: aloud)?$/.test(q))return {type:'readPage'}
 if(/^(?:continue|resume) reading$/.test(q))return {type:'resumeReading'}
 if(/^(?:describe|explain|summarize) (?:this|the current) (?:page|screen)$|^(?:read|list|show) (?:available |the )?(?:links|buttons|headings|actions|options)$|^what (?:can i do|is on this page)$/.test(q))return {type:'describePage'}
 if(/^(?:fill out|fill in|help me fill) (?:this|the) form$/.test(q))return {type:'formGuide'}
 if(/^(?:move to|focus|go to) (?:the )?(next|previous) field$/.test(q))return {type:'focusField',direction:q.includes('previous')?'previous':'next'}
 if(/^(?:submit|save) (?:this|the) form$/.test(q))return {type:'submitForm',confirm:true}
 const field=q.match(/^(?:fill|set|enter) (?:the )?(.+?) (?:with|to|as) (.+)$/)
 if(field)return {type:'fieldValue',label:field[1],value:field[2]}
 const title=q.match(/^(?:open|show|go to) (?:the )?course (.+)$/)
 if(title&&!/^(?:catalogue|catalog)(?: section| page| list)?$/.test(title[1]))return {type:'courseTitle',title:title[1]}
 if(/^(?:mark (?:this |the )?lesson (?:as )?complete|complete (?:this |the )?lesson)$/.test(q))return {type:'lessonProgress',value:true,confirm:true}
 if(/^(?:mark (?:this |the )?lesson (?:as )?incomplete|undo lesson progress)$/.test(q))return {type:'lessonProgress',value:false,confirm:true}
 if(/^(?:(?:open|go to|show) )?(?:the )?(next|previous) lesson$/.test(q))return {type:'lessonMove',direction:q.includes('next')?1:-1}
 if(/^(?:resume|start|continue) (?:this |the )?(?:course|lesson)$/.test(q))return {type:'resumeLesson'}
 if(/^(?:back|go back|return) to (?:the |this )?course$/.test(q))return {type:'backCourse'}
 if(/^(?:take|open|start) (?:the |this )?(?:module )?quiz$/.test(q))return {type:'openQuiz'}
 const answer=q.match(/^(?:select|choose|answer) (?:option )?([a-z]|\d+) (?:for|on) question (\d+|one|two|three|four|five)$/)
 if(answer)return {type:'error',message:'TARA is unavailable during student assessments. Choose your own answer on the quiz page.'}
 const option=q.match(/^(?:select|choose) (?:the )?(?:option )?(.+)$/)
 if(option)return {type:'selectOption',label:option[1]}
 if(/^(?:submit|finish) (?:the |this |my )?quiz$/.test(q))return {type:'error',message:'TARA is unavailable during student assessments. Submit your quiz using its own button.'}
 if(/^(?:play|resume) (?:the |this |lesson )?video$/.test(q))return control('lesson.video','play')
 if(/^(?:pause|stop) (?:the |this |lesson )?video$/.test(q))return control('lesson.video','pause')
 if(/^(?:scroll|move) (?:to the )?(top|bottom|up|down)(?: of the page)?$/.test(q))return {type:'scroll',direction:q.match(/(?:top|bottom|up|down)(?: of the page)?$/)[0].split(' ')[0]}
 if(/^(?:sign out|log out|logout)$/.test(q))return {type:'signOut',confirm:true}
 if(/^(?:delete|remove|publish|unpublish|change password|submit|save|change email|reset password|edit|update account|fill|type into)\b/.test(q))return {type:'error',message:'This action requires its dedicated form or an approved voice control. I will not change sensitive records or submit an unregistered form.'}
 const n=navigationIntent(q,role,{voice})
 const link=q.match(/^(?:open|click|activate|follow|go to) (?:the )?(.+)$/)
 if(link&&(!n||n.error?.startsWith('I cannot find')))return {type:'openVisible',label:link[1]}
 if(n)return n.error?{type:'error',message:n.error,login:n.login}:{type:'route',path:n.path,label:n.label}
 return null
}
export function planActions(raw,role,options={}){
 if(typeof raw!=='string'||raw.length>600)return null
 const profile=raw.trim().match(/^(?:(?:hey )?(?:tara|తారా|aira)[, ]+|please\s+)?(?:change|set|update) (?:my )?(?:profile name|display name|name) to (.{2,100}?)\s*[.!?]?$/i)
 if(profile&&!/\b(?:and then|and open|and enable|and disable|and change|and delete|and remove|and submit|and save|and reset|and publish|and set|then open)\b/i.test(profile[1])){
  if(!role)return {error:'Sign in to change your profile name.',login:true}
  return {actions:[{type:'profileName',value:profile[1].trim(),confirm:true}],confirm:true}
 }
 const field=raw.trim().match(/^(?:fill|enter) (?:the )?(.+?) (?:with|to|as) (.+?)\s*[.!?]?$/i)
 if(field&&!/\b(?:and then|and submit|and open|then submit)\b/i.test(field[2]))return {actions:[{type:'fieldValue',label:field[1],value:field[2]}],confirm:false}
 const text=prefix(raw).replace(/^stop[.!;, ]+(?=\w)/i,'')
 if(/^(?:what can i do|what is on this page)$/.test(text))return {actions:[{type:'describePage'}],confirm:false}
 if(/^(?:what|why|how|when|where|explain|define|tell me about|do not|don't|dont|never)\b/.test(text))return null
 // Break only at explicit action boundaries; a course name may contain "and".
 const clauses=text.split(/\s*(?:,\s*(?:and\s+)?(?:then\s+)?|\s+and\s+(?:then\s+)?|\s+then\s+)(?=(?:please\s+|now\s+)?(?:open|go|navigate|show|take|return|increase|decrease|make|enable|disable|turn|switch|set|change|apply|reset|restore|undo|save|load|back|search|find|filter|sort|clear|mark|select|choose|submit|enroll|enrol|resume|start|close|pause|play|sign|log|delete|remove|publish|unpublish|edit|fill|type|update|read|describe|list|move|focus|click|continue|stop)\b)/)
 const actions=clauses.map(c=>parseClause(c,role,options))
 if(!actions.some(Boolean)){
  // Keep clear application-control requests out of the general tutor.
  const appControl=/^(?:open|go|navigate|take me|show|enable|disable|turn|switch|increase|decrease|raise|lower|reduce|make|set|change|toggle|reset|restore|activate|deactivate)\b/.test(text)&&/\b(?:accessibility|font size|text size|text spacing|line spacing|letter spacing|word spacing|high contrast|dark mode|light mode|dark theme|light theme|dashboard|profile|courses|settings)\b/.test(text)
  return appControl?{error:'I could not match that to an AccessLearn control. Try "Open Accessibility Settings", "Increase font size", "Enable high contrast" or "Open Courses". Nothing was changed.'}:null
 }
 if(actions.some(a=>!a)||actions.length>8)return {error:'I could not understand every part of that instruction. Try shorter commands; nothing was changed.'}
 if(actions.slice(0,-1).some(a=>a.type==='readPage'||a.type==='resumeReading'||(a.type==='ordinal'&&a.read)))return {error:'Reading must be the last step. You can interrupt it and give the next command.'}
 const error=actions.find(a=>a.type==='error')
 if(error)return {error:error.message,login:error.login}
 // Never turn a destructive or ambiguous plan into a partial execution.
 return {actions,confirm:actions.some(a=>a.confirm)}
}
function preferenceMessage(key,value){
 if(key==='fontScale')return 'Text size is now '+Math.round(value*100)+'%.'
 if(key==='darkMode')return value?'Dark mode enabled.':'Light mode enabled.'
 return labels[key][0].toUpperCase()+labels[key].slice(1)+' '+(typeof value==='boolean'?(value?'enabled.':'disabled.'):'set to '+value+'.')
}
export function createActionController(adapter){
 const undo=[]
 const equal=(a,b)=>Object.keys(b).every(k=>a[k]===b[k])
 const preference=async(changes,signal)=>{
  if(!Object.entries(changes).every(([k,v])=>preferenceValue(k,v)))throw new Error('Unsupported preference value.')
  const before=adapter.preferences(),after={...before,...changes}
  const keys=Object.keys(changes).filter(k=>before[k]!==after[k])
  if(keys.length)adapter.setPreferences(after)
  if(!equal(adapter.preferences(),after))throw new Error('Preference change could not be verified.')
  await adapter.verifyPreferences?.(after,signal)
  if(!keys.length)return
  undo.push({before:Object.fromEntries(keys.map(k=>[k,before[k]])),after:Object.fromEntries(keys.map(k=>[k,after[k]]))})
  if(undo.length>20)undo.shift()
 }
 async function execute(plan,{confirmed=false,signal,onProgress}={}){
  if(plan.error)return {ok:false,message:plan.error}
  if(plan.confirm&&!confirmed)return {ok:false,confirmation:true,message:'Please confirm before I make these changes.'}
  const reports=[];let reading
  try{
   for(const a of plan.actions){
    signal?.throwIfAborted()
    if(['preference','step','toggle'].includes(a.type)){
     const p=adapter.preferences(),value=a.type==='preference'?a.value:a.type==='toggle'?!p[a.key]:stepPreference(a.key,p[a.key],a.delta)
     await preference({[a.key]:value},signal)
     reports.push(preferenceMessage(a.key,adapter.preferences()[a.key])+(a.key==='darkMode'&&adapter.preferences().highContrast?' High contrast still overrides theme colours.':''))
    }else if(a.type==='screenSupport'){
     await preference({enhancedFocus:true,showShortcuts:true,captionsEnabled:true,openTranscripts:true},signal)
     reports.push('Enhanced focus, skip link, captions and transcripts enabled. AccessLearn already provides semantic screen-reader support. Turn on your device screen reader separately if needed.')
    }else if(a.type==='reset'){await preference({...defaultPreferences},signal);reports.push('Accessibility defaults restored.')}
    else if(a.type==='preset'){
     const preset=accessibilityPresets.find(([name])=>name.toLowerCase()===a.name)
     if(!preset)throw new Error('Preset unavailable.')
     await preference({...defaultPreferences,...preset[1]},signal);reports.push(preset[0]+' preset applied.')
    }else if(a.type==='undo'){
     const last=undo.at(-1)
     if(!last)throw new Error('There is no accessibility change to undo.')
     if(!equal(adapter.preferences(),last.after))throw new Error('Those settings changed since the last TARA action. I will not overwrite your newer changes.')
     adapter.setPreferences({...adapter.preferences(),...last.before})
     if(!equal(adapter.preferences(),last.before))throw new Error('Undo could not be verified.')
     await adapter.verifyPreferences?.(adapter.preferences(),signal)
     undo.pop();reports.push('Last accessibility change undone.')
    }else if(a.type==='route'){await adapter.navigate(a.path,signal);reports.push('Opened '+a.label+'.')}
    else if(a.type==='savePreferences'){await adapter.savePreferences(signal);reports.push('Preferences saved to your account.')}
    else if(a.type==='loadPreferences'){const saved=await adapter.loadPreferences(signal);await preference(saved,signal);reports.push('Saved preferences loaded.')}
    else {const result=await adapter.perform(a,signal);if(typeof result==='string')reports.push(result);else{reports.push(result.message);if(result.reading)reading=result.reading}}
    onProgress?.(reports.at(-1))
   }
   return {ok:true,message:reports.join(' '),reading,undo:undo.length>0}
  }catch(e){return {ok:false,message:[...reports,signal?.aborted?'Action cancelled.':e.message].join(' '),undo:undo.length>0}}
 }
 return {execute,canUndo:()=>undo.length>0}
}
