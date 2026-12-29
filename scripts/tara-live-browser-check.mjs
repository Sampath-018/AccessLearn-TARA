import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {browserHost,browserPath} from './browser-host.mjs'
const originalSocket=globalThis.WebSocket,originalFetch=globalThis.fetch,priorProvider=process.env.TARA_PROVIDER,priorKey=process.env.GEMINI_API_KEY
process.env.TARA_PROVIDER='gemini';process.env.GEMINI_API_KEY='fixture-only'
const calls=[],silence=Buffer.alloc(4800).toString('base64');let release,closed=0
class ControlledSocket{
 constructor(){queueMicrotask(()=>this.onopen?.())}
 emit(value){this.onmessage?.({data:JSON.stringify(value)})}
 send(raw){const m=JSON.parse(raw);if(m.setup){assert.equal(m.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Kore');queueMicrotask(()=>this.emit({setupComplete:{}}));return}
  const input=JSON.parse(m.clientContent.turns[0].parts[0].text);calls.push(input)
  if(input.query==='A fallback question'){queueMicrotask(()=>this.onerror?.());return}
  queueMicrotask(()=>{this.emit({serverContent:{outputTranscription:{text:'Hello! '},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:silence}}]}}});release=()=>this.emit({serverContent:{outputTranscription:{text:'I am here.'},turnComplete:true,interactionStatus:'IDLE'}})})
 }
 close(){closed++}
}
globalThis.WebSocket=ControlledSocket
globalThis.fetch=async(url,options)=>{
 if(!String(url).startsWith('https://generativelanguage.googleapis.com/'))return originalFetch(url,options)
 assert.match(url,/:streamGenerateContent\?alt=sse$/)
 return new Response('data: '+JSON.stringify({candidates:[{content:{parts:[{text:'Normal Gemini fallback.'}]},finishReason:'STOP'}]})+'\n\n',{headers:{'Content-Type':'text/event-stream'}})
}
const host=await browserHost();let browser
try{
 host.use('dist');browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--disable-gpu','--autoplay-policy=no-user-gesture-required']})
 const context=await browser.newContext({viewport:{width:1280,height:800}})
 const reg=await context.request.post(host.url+'/api/auth/register',{headers:{Origin:host.url,'X-AccessLearn':'1'},data:{name:'Live TARA Test',email:'tara-live@test.invalid',password:'Test-password-681!'}});assert.equal(reg.status(),200)
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  window.liveStarts=0;window.liveStops=0
  const make=AudioContext.prototype.createBufferSource;AudioContext.prototype.createBufferSource=function(){const node=make.call(this),start=node.start.bind(node),stop=node.stop.bind(node);node.start=(...a)=>{window.liveStarts++;return start(...a)};node.stop=(...a)=>{window.liveStops++;return stop(...a)};return node}
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Microsoft Neerja Natural',lang:'en-IN',localService:true}],speak(u){setTimeout(()=>u.onend?.(),20)},cancel(){}}})
 })
 await page.goto(host.url);await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 const assistant=page.getByRole('region',{name:'TARA AI assistant'}),log=assistant.getByRole('log'),sendButton=assistant.getByRole('button',{name:'Send question'})
 await assistant.getByRole('button',{name:'Use Gemini AI'}).click();await assistant.getByLabel('Gemini Live voice (uses Live model quota)').check()
 async function send(q){await sendButton.waitFor();await assistant.getByLabel('Message TARA').fill(q);await sendButton.click()}
 await send('Hi Tara');await page.waitForFunction(()=>window.liveStarts===1);await log.getByLabel('Response arriving').waitFor();assert.equal(closed,0)
 release();await log.getByText('Hello! I am here.',{exact:true}).waitFor();await log.getByText(/First Live audio:/).waitFor();await sendButton.waitFor();assert.equal(closed,1)
 console.log('PASS: real browser PCM playback starts before the Live turn ends; native transcript and server timing displayed.')
 await send('Tell me something interesting');await page.waitForFunction(()=>window.liveStarts===2);await assistant.getByRole('button',{name:'Stop',exact:true}).click();await sendButton.waitFor();assert.equal(closed,2)
 assert.ok(calls[1].history.some(m=>m.question==='Hi Tara'))
 await send('Open Courses');await page.waitForURL('**/courses');await sendButton.waitFor();assert.equal(calls.length,2)
 await send('A fallback question');await log.getByText('Normal Gemini fallback.',{exact:true}).waitFor();await log.getByText('Live voice unavailable; normal Gemini response used.').waitFor();await sendButton.waitFor()
 await send('Another question');await sendButton.waitFor();assert.equal(calls.length,3,'cooldown suppresses repeated Live attempts')
 assert.deepEqual(errors,[]);console.log('PASS: interruption closes upstream socket, verified route bypasses Live, unavailable Live model falls back with cooldown.')
}finally{
 await browser?.close();await host.close();globalThis.WebSocket=originalSocket;globalThis.fetch=originalFetch
 if(priorProvider===undefined)delete process.env.TARA_PROVIDER;else process.env.TARA_PROVIDER=priorProvider
 if(priorKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=priorKey
}
