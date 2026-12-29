import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {browserPath,browserHost} from './browser-host.mjs'
const host=await browserHost()
let browser
const fixture=await mkdtemp(join(tmpdir(),'aira-voice-'))
const wav=join(fixture,'test-input.wav')
const sampleRate=16000, samples=sampleRate*5
const wave=Buffer.alloc(44+samples*2)
wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(sampleRate,24);wave.writeUInt32LE(sampleRate*2,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(samples*2,40)
for(let i=0;i<samples;i++){
 const t=i/sampleRate
 const sound=t>=.15&&t<=1.35?Math.round(7000*Math.sin(2*Math.PI*220*t)+2500*Math.sin(2*Math.PI*510*t)):0
 wave.writeInt16LE(sound,44+i*2)
}
await writeFile(wav,wave)
try{
 host.use('dist')
 browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+wav,'--disable-gpu']})
 const page=await browser.newPage()
 // Disable speech noise filtering only for the synthetic tone input, not the app.
 await page.addInitScript(()=>{
  const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
  window.micOpens=0;window.testTracks=[];window.testAutoInterrupt=false;window.triggerInterrupt=false;window.longPlayback=false;window.cancelledPlayback=0
  navigator.mediaDevices.getUserMedia=async constraints=>{
   window.micOpens++
   const stream=await original({...constraints,audio:{...constraints.audio,noiseSuppression:false,echoCancellation:false,autoGainControl:false}})
   for(const track of stream.getAudioTracks()){if(window.testAutoInterrupt){const originalSettings=track.getSettings.bind(track);track.getSettings=()=>({...originalSettings(),echoCancellation:true})}window.testTracks.push(track)}return stream
  }
  // Inject controlled foreground audio into the actual local interrupt monitor.
  // Keep the browser's real audio analyser for normal recorded speech capture.
  const originalAudio=AnalyserNode.prototype.getFloatTimeDomainData
  AnalyserNode.prototype.getFloatTimeDomainData=function(buffer){
   if(window.testAutoInterrupt&&document.querySelector('.aira-live-panel')?.dataset.voiceState==='speaking'){buffer.fill(window.triggerInterrupt?.04:0);return}
   originalAudio.call(this,buffer)
  }
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  Object.defineProperty(window,'speechSynthesis',{value:{cancel(){if(window.longPlayback){window.cancelledPlayback++;window.longPlayback=false;window.triggerInterrupt=false}},speak(u){if(!window.longPlayback)setTimeout(()=>u.onend?.({type:'end'}),60)}}})
 })
 await page.context().grantPermissions(['microphone'],{origin:host.url})
 const failures=[]
 page.on('pageerror',e=>failures.push(e.message))
 // Use actual browser microphone capture with a synthetic device, but simulate the remote transcript.
 await page.route('**/api/auth/me',r=>r.fulfill({json:{user:{id:'voice-test',name:'Voice Test',role:'student'}}}))
 await page.route('**/api/preferences',r=>r.fulfill({json:{preferences:{}}}))
 await page.route('**/api/aira',r=>{if(r.request().method()==='POST')chatRequests++;return r.fulfill({json:r.request().method()==='GET'?{provider:'Gemini'}:{answer:'A test academic answer.',generated:true,mode:'Gemini'}})})
 let command='AIRA, open the Courses section',recordings=0,chatRequests=0,queued=[]
 await page.route('**/api/aira/voice',async r=>{
  const body=r.request().postDataJSON()
  assert.match(body.mime,/^audio\//)
  assert.ok(Buffer.from(body.audio,'base64').length>300)
  recordings++
  assert.equal(await page.evaluate(()=>window.testTracks.at(-1).enabled===false||window.testTracks.at(-1).readyState==='ended'),true,'No live audio captured while transcribing')
  await r.fulfill({json:{transcript:queued.shift()||command}})
 })
 await page.goto(host.url); await page.waitForTimeout(1000)
 await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 await page.getByRole('button',{name:'Use Gemini AI'}).click()
 const mic=()=>page.getByRole('button',{name:'Dictate question'})
 const stop=()=>page.getByRole('button',{name:'Stop microphone'})
 async function say(text){
  command=text
  const started=performance.now(); await page.evaluate(()=>{window.voiceTrace=[];window.voiceObserver?.disconnect();window.voiceObserver=new MutationObserver(()=>{const text=document.querySelector('.aira-status')?.textContent;if(text&&window.voiceTrace.at(-1)?.text!==text)window.voiceTrace.push({text,ms:Math.round(performance.now())})});window.voiceObserver.observe(document.querySelector('.aira-status'),{subtree:true,childList:true,characterData:true})})
  await mic().click()
  await page.getByText('Listening. Speak now, then pause or tap Stop.',{exact:true}).or(page.getByText('Voice detected. Listening.',{exact:true})).first().waitFor()
  // No manual stop: assert the actual app automatically detects silence.
  const expected=recordings+1
  await page.waitForFunction(()=>document.querySelector('[aria-label="Dictate question"]')!==null,{},{timeout:9000})
  assert.equal(recordings,expected)
  const ms=Math.round(performance.now()-started)
  console.log('Automatic capture + mocked transcription:',ms,'ms;',text,await page.evaluate(()=>window.voiceTrace))
  assert.ok(ms<9000,'automatic recording should finish without manual stop')
 }
 await say(command)
 await page.waitForURL('**/courses',{timeout:8000})
 await page.getByText('Opened Courses.',{exact:true}).first().waitFor()
 await say('Open accessibility settings')
 await page.waitForURL('**/student/accessibility')
 await page.getByText('Opened Accessibility Settings.',{exact:true}).first().waitFor()
 await say('Explain recursion')
 await page.getByRole('textbox',{name:'Message TARA'}).waitFor()
 await page.waitForFunction(()=>document.querySelector('[aria-label="Message TARA"]')?.value==='Explain recursion')
 await page.getByRole('button',{name:'Send question'}).click()
 await page.getByText('A test academic answer.',{exact:true}).waitFor()
 assert.equal(recordings,3);assert.equal(chatRequests,1)
 assert.deepEqual(failures,[])
 // Actual recorded continuous conversation: only one permission/capture setup
 // for all three turns. This synthetic fixture plays a tone every five seconds.
 const opens=await page.evaluate(()=>window.micOpens)
 queued=['Increase font size','Enable high contrast mode','Stop voice conversation']
 await page.getByRole('button',{name:'Start voice conversation'}).click()
 await page.getByText('Voice conversation stopped.',{exact:true}).last().waitFor({timeout:28000})
 assert.equal(await page.evaluate(()=>window.micOpens),opens+1)
 assert.equal(recordings,6);assert.equal(chatRequests,1)
 assert.equal(await page.evaluate(()=>window.testTracks.at(-1).readyState),'ended')
 await page.waitForFunction(()=>document.documentElement.style.fontSize==='17.6px'&&document.documentElement.classList.contains('high-contrast'))
 console.log('PASS: continuous recorded voice used one microphone stream for three consecutive commands and released it on stop')
 // Test hands-free barge-in with the actual browser capture pipeline, a
 // simulated echo-cancelled foreground-speech signal and controlled TTS.
 const opensBeforeInterrupt=await page.evaluate(()=>window.micOpens)
 await page.evaluate(()=>{window.testAutoInterrupt=true;window.longPlayback=true})
 queued=['Open Courses','Go to Dashboard','Stop voice conversation']
 await page.getByRole('button',{name:'Start voice conversation'}).click()
 await page.waitForFunction(()=>document.querySelector('.aira-live-panel')?.dataset.voiceState==='speaking',{},{timeout:10000})
 await page.getByText('Speak to interrupt, or tap Interrupt.',{exact:true}).waitFor()
 const beforeInterrupt=recordings
 await page.evaluate(()=>{window.triggerInterrupt=true})
 await page.waitForFunction(()=>window.cancelledPlayback===1)
 await page.waitForURL('**/student/dashboard',{timeout:12000})
 await page.locator('.aira-live-panel').waitFor({state:'detached',timeout:15000})
 assert.equal(recordings,beforeInterrupt+2)
 assert.equal(await page.evaluate(()=>window.micOpens),opensBeforeInterrupt+1)
 assert.equal(await page.evaluate(()=>window.testTracks.at(-1).readyState),'ended')
 assert.equal(chatRequests,1)
 console.log('PASS: foreground speech automatically interrupted TTS, resumed recording, navigated, and stopped with no duplicate capture')
 // Simulate an available on-device browser recognizer. Interim words are shown;
 // final navigation occurs without a cloud recording or tutor request.
 await page.addInitScript(()=>{
  class LocalRecognizer{
   static async available(){return 'available'}
   start(){
    this.onstart?.()
    setTimeout(()=>this.onresult?.({results:[Object.assign([{transcript:'Open'}],{isFinal:false})]}),20)
    setTimeout(()=>this.onresult?.({results:[Object.assign([{transcript:'Open my dashboard'}],{isFinal:true})]}),300)
   }
   abort(){}
   stop(){}
  }
  Object.defineProperty(LocalRecognizer.prototype,'processLocally',{value:false,writable:true})
  window.SpeechRecognition=LocalRecognizer
 })
 await page.goto(host.url+'/courses')
 await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 await page.getByLabel('Dictation language').selectOption('en-IN')
 await page.getByText('Fast on-device recognition ready').waitFor()
 await mic().click()
 await page.waitForFunction(()=>document.querySelector('[aria-label="Message TARA"]')?.value==='Open')
 await page.waitForURL('**/student/dashboard',{timeout:3000})
 await page.getByText('Opened Dashboard.',{exact:true}).first().waitFor()
 assert.equal(recordings,9);assert.equal(chatRequests,1)
 console.log('PASS: browser capture, automatic silence detection, upload, local zero-API navigation and academic chat')
}finally{await browser?.close();await host.close();await rm(fixture,{recursive:true,force:true})}
