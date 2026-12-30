import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {browserPath,browserHost} from './browser-host.mjs'
const host=await browserHost()
let browser
try{
 host.use('dist')
 browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--disable-gpu']})
 const context=await browser.newContext()
 const headers={Origin:host.url,'X-AccessLearn':'1'}
 const reg=await context.request.post(host.url+'/api/auth/register',{headers,data:{name:'Voice Tester',email:'voice@test.invalid',password:'Test-password-681!'}})
 assert.equal(reg.status(),200,await reg.text())
 const page=await context.newPage()
 const failures=[]
 page.on('pageerror',e=>failures.push(e.message))
 let calls=0
 page.on('request',r=>{if(r.method()==='POST'&&/\/api\/aira(?:\/voice)?$/.test(r.url()))calls++})
 await page.addInitScript(()=>{
  window.voiceQueue=[]
  window.voiceFinalTimes=[]
  class Recognizer{
   static async available(){return 'available'}
   start(){
    this.onstart?.()
    const text=window.voiceQueue.shift()
    this.timeout=setTimeout(()=>{
     if(text){window.voiceFinalTimes.push(performance.now());this.onresult?.({results:[Object.assign([{transcript:text}],{isFinal:true})]})}
     else this.onerror?.({error:'no-speech'})
    },150)
   }
   abort(){clearTimeout(this.timeout)}
   stop(){this.onend?.()}
  }
  Object.defineProperty(Recognizer.prototype,'processLocally',{value:false,writable:true})
  window.SpeechRecognition=Recognizer
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Zira',lang:'en-US'}],cancel(){},speak(u){setTimeout(()=>u.onend?.({type:'end'}),60)}}})
 })
 // Simulate enabled provider, but leave all actual controls and Redux intact.
 await page.route('**/api/aira',async route=>{
  if(route.request().method()==='GET')await route.fulfill({json:{provider:'Gemini',actionRevision:'tara-agent-5'}})
  else await route.continue()
 })
 await page.goto(host.url)
 await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 await page.getByLabel('Dictation language').selectOption('en-IN')
 await page.getByText('Fast on-device recognition ready').waitFor()
 const assistant=page.getByRole('region',{name:'TARA AI assistant'})
 const log=assistant.getByRole('log')
 async function send(q){
  const box=assistant.getByRole('textbox',{name:'Message TARA'})
  await box.fill(q);await assistant.getByRole('button',{name:'Send question'}).click()
 }
 const reply=text=>log.getByText(text,{exact:true}).last().waitFor()
 await assistant.getByRole('button',{name:'Use Gemini AI'}).click()
 const exact=[
  ['Open Accessibility Settings.','Opened Accessibility Settings.',()=>page.waitForURL('**/student/accessibility')],
  ['Increase font size.','Text size is now 110%.',()=>page.waitForFunction(()=>document.documentElement.style.fontSize==='17.6px')],
  ['Decrease font size.','Text size is now 100%.',()=>page.waitForFunction(()=>document.documentElement.style.fontSize==='16px')],
  ['Enable high contrast mode.','High contrast enabled.',()=>page.waitForFunction(()=>document.documentElement.classList.contains('high-contrast'))],
  ['Disable high contrast mode.','High contrast disabled.',()=>page.waitForFunction(()=>!document.documentElement.classList.contains('high-contrast'))],
  ['Enable dark mode.','Dark mode enabled.',()=>page.waitForFunction(()=>document.documentElement.classList.contains('dark-mode'))],
  ['Increase text spacing.','Line spacing set to 2.',()=>page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--line-height')==='2')],
  ['Open Courses.','Opened Courses.',()=>page.waitForURL('**/courses')],
  ['Go to Dashboard.','Opened Dashboard.',()=>page.waitForURL('**/student/dashboard')]
 ]
 const measured=[]
 for(const [command,message,verify] of exact){
  await page.evaluate(text=>window.voiceQueue.push(text),command)
  await assistant.getByRole('button',{name:'Dictate question'}).click()
  await reply(message);await verify()
  const elapsed=await page.evaluate(()=>performance.now()-window.voiceFinalTimes.at(-1))
  measured.push([command,Math.round(elapsed)])
 }
 assert.equal(calls,0)
 console.log('PASS: requested voice commands with Gemini enabled; final-recognition to verified UI (ms): '+JSON.stringify(measured))
 await send('Enable light mode');await reply('Light mode enabled.')
 await send('Decrease text spacing');await reply('Line spacing set to 1.65.')
 // Continuous voice: three subsequent commands without clicking microphone again.
 await page.evaluate(()=>window.voiceQueue.push('Open accessibility settings','Increase font size twice','Enable high contrast','Stop voice conversation'))
 await assistant.getByRole('button',{name:'Start voice conversation'}).click()
 await reply('Voice conversation stopped.')
 await page.waitForURL('**/student/accessibility')
 await page.waitForFunction(()=>document.documentElement.style.fontSize==='19.2px'&&document.documentElement.classList.contains('high-contrast'))
 assert.equal(await page.getByLabel('High contrast',{exact:true}).isChecked(),true)
 assert.equal(calls,0)
 // Confirmation prevents the requested reset until confirmed.
 await send('Reset accessibility settings')
 const confirmation=assistant.getByRole('group',{name:'Confirm requested action'})
 await confirmation.waitFor()
 assert.equal(await page.getByLabel('High contrast',{exact:true}).isChecked(),true)
 await confirmation.getByRole('button',{name:'Cancel'}).click()
 await reply('Cancelled. Nothing was changed.')
 assert.equal(await page.getByLabel('High contrast',{exact:true}).isChecked(),true)
 await send('Reset accessibility settings')
 await confirmation.getByRole('button',{name:'Confirm',exact:true}).click()
 await reply('Accessibility defaults restored.')
 await page.waitForFunction(()=>document.documentElement.style.fontSize==='16px'&&!document.documentElement.classList.contains('high-contrast'))
 await assistant.getByRole('button',{name:'Undo accessibility change'}).click()
 await reply('Last accessibility change undone.')
 await page.waitForFunction(()=>document.documentElement.style.fontSize==='19.2px'&&document.documentElement.classList.contains('high-contrast'))
 // Save to account via existing endpoint and verify persisted response.
 await send('Save preferences')
 await confirmation.getByRole('button',{name:'Confirm',exact:true}).click()
 await reply('Preferences saved to your account.')
 const saved=await (await context.request.get(host.url+'/api/preferences')).json()
 assert.equal(saved.preferences.fontScale,1.2);assert.equal(saved.preferences.highContrast,true)
 // Run a compound route and real controlled filter actions.
 await send('Open Courses and search courses for React and show beginner courses and sort courses alphabetically')
 await page.waitForURL('**/courses')
 await page.waitForFunction(()=>document.querySelector('[aria-label="Search courses"]').value==='react'&&document.querySelector('[aria-label="Course level"]').value==='Beginner'&&document.querySelector('[aria-label="Sort courses"]').value==='alphabetical')
 await send('Clear course filters')
 await reply('Course filters cleared.')
 assert.equal(await page.getByRole('searchbox',{name:'Search courses'}).inputValue(),'')
 // Actual enrollment with confirmation + server verification.
 await send('Open course C Programming')
 await page.waitForURL('**/courses/00000000-0000-4000-8000-000000000004')
 await send('Enroll me in this course')
 await confirmation.getByRole('button',{name:'Confirm',exact:true}).click()
 await reply('Enrollment in C Programming verified.')
 await page.waitForURL('**/student/courses/00000000-0000-4000-8000-000000000004')
 await send('Start lesson')
 await page.waitForURL('**/student/lessons/*')
 await send('Mark lesson complete')
 await confirmation.getByRole('button',{name:'Confirm',exact:true}).click()
 await reply('Lesson marked complete. Progress saved.')
 const learning=await (await context.request.get(host.url+'/api/learning')).json()
 assert.ok(learning.completed.length)
 // TARA is fully unmounted for the quiz. Opening the quiz is allowed, but
 // answer selection and submission use only the assessment's own controls.
 await send('Open module quiz')
 await page.waitForURL('**/student/quizzes/*')
 await page.getByRole('region',{name:'TARA AI assistant'}).waitFor({state:'detached'})
 assert.equal(await page.getByRole('button',{name:'Ask TARA AI assistant'}).count(),0)
 await page.keyboard.press('Alt+m')
 assert.equal(await page.getByRole('region',{name:'TARA AI assistant'}).count(),0)
 const quizId=new URL(page.url()).pathname.split('/').at(-1)
 const {quiz}=await (await context.request.get(host.url+'/api/quizzes/'+quizId)).json()
 for(const question of quiz.questions){
  await page.locator('input[type=radio][name="'+question.id+'"]').first().check()
 }
 assert.equal(await page.locator('form.reading input[type=radio]:checked').count(),quiz.questions.length)
 await page.getByRole('button',{name:'Submit quiz',exact:true}).click()
 await page.waitForURL('**/student/results/*')
 await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 // Sensitive profile changes require a separate confirmation.
 await send('Change my profile name to Voice Control Tester')
 await confirmation.getByRole('button',{name:'Confirm',exact:true}).click()
 await reply('Your profile name has been updated and verified.')
 await page.waitForURL('**/student/profile')
 assert.equal((await (await context.request.get(host.url+'/api/auth/me')).json()).user.name,'Voice Control Tester')
 // Open studio from any page and use its registered layout control.
 await send('Open code studio')
 await page.waitForURL('**/studio')
 await send('Show split layout')
 await reply('Studio layout set to split.')
 assert.equal(await page.getByRole('button',{name:'Split',exact:true}).getAttribute('aria-pressed'),'true')
 assert.equal(calls,0)
 assert.deepEqual(failures,[])
 console.log('PASS: continuous voice, compound navigation, Redux styles, confirm/cancel, undo, persisted preferences, filters, enrollment, lesson progress, quiz submission, profile update, studio controls, zero AI requests')
}finally{await browser?.close();await host.close()}
