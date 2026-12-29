import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {browserPath,browserHost} from './browser-host.mjs'
const host=await browserHost(),fixture=await mkdtemp(join(tmpdir(),'tara-auto-'))
let browser
const sampleRate=16000,samples=sampleRate*4,wav=Buffer.alloc(44+samples*2)
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(sampleRate,24);wav.writeUInt32LE(sampleRate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40)
for(let i=0;i<samples;i++){const t=i/sampleRate;wav.writeInt16LE(t>.15&&t<1.2?Math.round(7000*Math.sin(2*Math.PI*220*t)):0,44+i*2)}
const path=join(fixture,'input.wav');await writeFile(path,wav)
try{
 host.use('dist')
 browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--disable-gpu','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+path]})
 const page=await browser.newPage()
 const messages=[
 ['Hi TARA, how are you?','Hey! I am TARA. How are you?','en'],
 ['నాకు Java అర్థం కావడం లేదు.','పర్లేదు! నేను TARA. Java నేర్చుకుందాం.','te'],
 ['TARA, naaku Redux simple ga explain cheyyi.','Redux ante state manage cheyyadam. Nenu TARA.','mixed'],
 ['తారా, font size పెంచు.'],
 ['Stop voice conversation']
 ]
 let transcriptions=0,requests=[],voiceRequests=[]
 await page.context().grantPermissions(['microphone'],{origin:host.url})
 await page.addInitScript(()=>{
  window.mics=0;window.spoken=[];window.streamTracks=[]
  const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
  navigator.mediaDevices.getUserMedia=async constraints=>{
   window.mics++
   const s=await get({...constraints,audio:{...constraints.audio,noiseSuppression:false,echoCancellation:false,autoGainControl:false}})
   window.streamTracks.push(...s.getAudioTracks());return s
  }
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Microsoft Neerja Natural',lang:'en-IN',localService:true},{name:'Microsoft Shruti Natural',lang:'te-IN',localService:true}],speak(u){window.spoken.push({text:u.text,lang:u.lang});setTimeout(()=>u.onend?.(),60)},cancel(){}}})
  // Controlled playback object verifies cloud TTS is delivered to the audio
  // player and returns to listening, without making speaker noise in the test.
  window.Audio=class{constructor(src){this.src=src}async play(){window.cloudPlayed=(window.cloudPlayed||0)+1;this.onplaying?.();setTimeout(()=>this.onended?.(),60)}pause(){}removeAttribute(){}load(){}}
  // Even if a local English recognizer exists, auto mode must not use it.
  class LocalRecognition{static async available(){return 'available'}start(){window.nativeStarts=(window.nativeStarts||0)+1}}
  Object.defineProperty(LocalRecognition.prototype,'processLocally',{value:false,writable:true});window.SpeechRecognition=LocalRecognition
 })
 await page.route('**/api/auth/me',r=>r.fulfill({json:{user:{id:'tara-voice-test',name:'Tara Voice Test',role:'student'}}}))
 await page.route('**/api/preferences',r=>r.fulfill({json:{preferences:{}}}))
 await page.route('**/api/aira',async r=>{
  if(r.request().method()==='GET')return r.fulfill({json:{provider:'Gemini',actionRevision:'tara-agent-5'}})
  const body=r.request().postDataJSON();requests.push(body)
  const m=messages.find(t=>t[0]===body.question)
  assert.ok(m?.[1]);assert.equal(body.conversation,true)
  await r.fulfill({json:{answer:m[1],language:m[2],generated:true,mode:'Gemini'}})
 })
 await page.route('**/api/aira/voice',async r=>{
  const data=r.request().postDataJSON();assert.ok(Buffer.from(data.audio,'base64').length>300)
  const m=messages[transcriptions++];assert.ok(m,'no duplicate transcription')
  await r.fulfill({json:{transcript:m[0]}})
 })
 await page.route('**/api/aira/speak',async r=>{
  const body=r.request().postDataJSON();voiceRequests.push(body)
  assert.equal(body.language,'mixed');assert.ok(body.text.includes('తారా')&&!body.text.includes('TARA'))
  await r.fulfill({json:{audio:wav.toString('base64'),mime:'audio/wav'}})
 })
 await page.goto(host.url)
 await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 const assistant=page.getByRole('region',{name:'TARA AI assistant'})
 await assistant.getByRole('button',{name:'Use Gemini AI'}).click()
 await assistant.getByText('Auto language recognition ready').waitFor()
 assert.equal(await assistant.getByLabel('Dictation language').inputValue(),'auto')
 await assistant.getByRole('button',{name:'Start voice conversation'}).click()
 await assistant.getByRole('log').getByText('Voice conversation stopped.',{exact:true}).waitFor({timeout:45000})
 await page.locator('.aira-live-panel').waitFor({state:'detached'})
 await page.waitForFunction(()=>document.documentElement.style.fontSize==='17.6px')
 assert.equal(transcriptions,5);assert.equal(requests.length,3);assert.equal(voiceRequests.length,1)
 assert.equal(requests[2].history.at(-1).question,messages[1][0])
 const actual=await page.evaluate(()=>({mics:window.mics,track:window.streamTracks.at(-1).readyState,spoken:window.spoken,cloudPlayed:window.cloudPlayed,native:window.nativeStarts||0}))
 assert.equal(actual.mics,1);assert.equal(actual.track,'ended');assert.equal(actual.native,0);assert.equal(actual.cloudPlayed,1)
 assert.equal(actual.spoken[0].text,'Hey! I am Tara. How are you?');assert.equal(actual.spoken[0].lang,'en-IN')
 assert.equal(actual.spoken[1].lang,'te-IN');assert.ok(actual.spoken[1].text.includes('తారా'))
 assert.equal(actual.spoken[2].lang,'te-IN')
 console.log('PASS: five consecutive recorded turns in automatic language mode; English, Telugu and Teluglish response routing; name normalization; provider TTS fallback; verified Telugu Redux action; one microphone stream, no language changes or duplicate requests.')
}finally{await browser?.close();await host.close();await rm(fixture,{recursive:true,force:true})}

