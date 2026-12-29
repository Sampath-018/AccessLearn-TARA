import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {browserPath,browserHost} from './browser-host.mjs'
const host=await browserHost()
let browser
try{
 host.use('dist')
 browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--disable-gpu']})
 const context=await browser.newContext({viewport:{width:1280,height:800}})
 const headers={Origin:host.url,'X-AccessLearn':'1'}
 const reg=await context.request.post(host.url+'/api/auth/register',{headers,data:{name:'Conversation Tester',email:'conversation@test.invalid',password:'Test-password-681!'}})
 assert.equal(reg.status(),200,await reg.text())
 const page=await context.newPage(),requests=[],failures=[]
 page.on('pageerror',e=>failures.push(e.message))
 await page.route('**/api/aira',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{provider:'Gemini',actionRevision:'tara-agent-5'}})
  const body=route.request().postDataJSON();requests.push(body)
  assert.equal(body.conversation,true)
  await new Promise(r=>setTimeout(r,200))
  const answer=body.question==='Hi TARA, how are you?'?'Hello! I am doing well. How can I help you today?':body.question==='What is React?'?'React is a JavaScript library for building user interfaces.':'For example, a React component can display a button.'
  await route.fulfill({json:{answer,generated:true,mode:'Gemini'}})
 })
 await page.addInitScript(()=>{
  window.trace={starts:0,active:0,maximum:0,speaks:[],cancelled:0,overlaps:0}
  class Recognition{
   static async available(){return 'available'}
   start(){window.recognizer=this;window.trace.starts++;window.trace.active++;window.trace.maximum=Math.max(window.trace.maximum,window.trace.active);if(window.playback)window.trace.overlaps++;this.onstart?.()}
   abort(){if(window.recognizer===this){window.recognizer=null;window.trace.active--}}
   stop(){if(window.recognizer===this){this.abort();this.onend?.()}}
  }
  Object.defineProperty(Recognition.prototype,'processLocally',{value:false,writable:true})
  window.SpeechRecognition=Recognition
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices(){return [{name:'Microsoft Neerja Natural',lang:'en-IN',localService:true}]},
   speak(u){if(window.trace.active)window.trace.overlaps++;window.playback=u;window.trace.speaks.push({text:u.text,voice:u.voice?.name});u.onstart?.()},
   cancel(){if(window.playback){window.playback=null;window.trace.cancelled++}}
  }})
  window.say=(text,final=true)=>window.recognizer?.onresult?.({results:[Object.assign([{transcript:text}],{isFinal:final})]})
  window.finishPlayback=()=>{const u=window.playback;window.playback=null;u?.onend?.()}
  window.silence=()=>{const r=window.recognizer;r?.abort();r?.onerror?.({error:'no-speech'})}
 })
 await page.goto(host.url)
 await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 await page.getByRole('button',{name:'Use Gemini AI'}).click()
 await page.getByLabel('Dictation language').selectOption('en-IN')
 await page.getByText('Fast on-device recognition ready').waitFor()
 const assistant=page.getByRole('region',{name:'TARA AI assistant'}),stage=page.locator('.aira-live-panel')
 const state=async name=>{await page.waitForFunction(s=>document.querySelector('.aira-live-panel')?.dataset.voiceState===s,name)}
 const listening=async()=>{await state('listening');await page.waitForFunction(()=>window.trace.active===1)}
 const speaking=async text=>{await state('speaking');await page.waitForFunction(t=>window.playback?.text===t,text)}
 const say=async text=>{await listening();await page.evaluate(t=>window.say(t),text)}
 const finish=async()=>{await page.evaluate(()=>window.finishPlayback());await listening()}
 await assistant.getByRole('button',{name:'Start voice conversation'}).click()
 await listening()
 await page.evaluate(()=>window.say('Hi TARA',false))
 await stage.getByLabel('Live transcription').getByText('Hi TARA').waitFor()
 await page.evaluate(()=>window.say('Hi TARA, how are you?'))
 await speaking('Hello! I am doing well. How can I help you today?')
 if(process.env.AIRA_SCREENSHOT)await page.screenshot({path:process.env.AIRA_SCREENSHOT})
 await finish()
 await say('What is React?')
 await state('thinking');await speaking('React is a JavaScript library for building user interfaces.')
 await finish()
 await say('Can you give an example?')
 await speaking('For example, a React component can display a button.')
 assert.equal(requests.length,3)
 assert.equal(requests[2].history.at(-1).question,'What is React?')
 assert.equal(requests[2].history.at(-1).answer,'React is a JavaScript library for building user interfaces.')
 // Interrupt real playback state using accessible control, before onend.
 await stage.getByRole('button',{name:'Interrupt',exact:true}).click()
 await listening()
 assert.ok(await page.evaluate(()=>window.trace.cancelled>0))
 await say('Can you help me find my courses?')
 await speaking('Opened My enrolled courses.')
 await page.waitForURL('**/student/courses')
 await finish()
 await say('Can you take me to accessibility settings?')
 await speaking('Opened Accessibility Settings.')
 await page.waitForURL('**/student/accessibility')
 await finish()
 await say('Can you increase the text size?')
 await speaking('Text size is now 110%.')
 await page.waitForFunction(()=>document.documentElement.style.fontSize==='17.6px')
 // Mute during playback: it must not auto-start a microphone afterward.
 await stage.getByRole('button',{name:'Mute microphone'}).click()
 await page.evaluate(()=>window.finishPlayback())
 await state('muted');await page.waitForTimeout(400)
 assert.equal(await page.evaluate(()=>window.trace.active),0)
 await stage.getByRole('button',{name:'Unmute microphone'}).click()
 await listening()
 const starts=await page.evaluate(()=>window.trace.starts)
 await page.evaluate(()=>window.silence())
 await page.waitForFunction(n=>window.trace.starts>n,starts)
 await listening()
 // Ensure a late recognition result cannot update the app after ending.
 await stage.getByRole('button',{name:'Stop voice conversation'}).click()
 await stage.waitFor({state:'detached'})
 await page.waitForTimeout(350)
 const trace=await page.evaluate(()=>window.trace)
 assert.equal(trace.active,0);assert.equal(trace.maximum,1);assert.equal(trace.overlaps,0)
 assert.equal(trace.speaks.length,6)
 assert.ok(trace.speaks.every(s=>s.voice==='Microsoft Neerja Natural'))
 assert.equal(requests.length,3,'only general chat turns use AI')
 assert.deepEqual(failures,[])
 console.log('PASS: six spoken turns, live interim transcription, contextual follow-up, automatic restart, manual interruption, mute/unmute, silence recovery, end, verified Redux/navigation and no duplicate recognition or playback overlap')
}finally{await browser?.close();await host.close()}

