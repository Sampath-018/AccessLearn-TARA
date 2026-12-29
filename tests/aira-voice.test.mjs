import {test} from 'node:test'
import assert from 'node:assert/strict'
import {navigationIntent} from '../src/components/aira-navigation.mjs'
import {microphonePolicy,nativeVoice,recordVoice,audioPayload,voiceError,createVoiceDetector,localVoiceAvailability,prepareLocalVoice,createVoiceCapturePool,createInterruptionDetector,watchForInterruption,selectSpeechVoice,isSpeechEcho} from '../src/components/aira-voice.mjs'
import {transcribeAudio,voiceSchema} from '../server/aira.mjs'
const student='student',admin='admin'
test('voice routes map natural phrases to real role-aware destinations',()=>{
 const cases=[
  ['AIRA, open the Courses section.','/courses'],
  ['Could you please open Accessibility Settings?','/student/accessibility'],
  ['Go to my dashboard.','/student/dashboard'],
  ['Show my enrolled courses.','/student/courses'],
  ['Navigate to the home page.','/'],
  ['Hey AIRA, open my profile.','/student/profile'],
  ['Please take me to my attendance','/student/attendance'],
  ['Show me courses I enrolled in','/student/courses']
 ]
 for(const [command,path] of cases)assert.equal(navigationIntent(command,student,{voice:true})?.path,path,command)
 assert.equal(navigationIntent('Open my dashboard',admin).path,'/admin/dashboard')
 assert.equal(navigationIntent('Open my profile',admin).path,'/admin/profile')
 assert.equal(navigationIntent('Open accessibility settings',admin).path,'/accessibility')
 assert.ok(navigationIntent('Show my enrolled courses',admin).error)
 assert.ok(navigationIntent('Open my profile',null).login)
 assert.ok(navigationIntent('Open unknown section',student).error)
})
test('chat questions are not mistaken for navigation',()=>{
 for(const phrase of ['What is accessibility?','Explain courses','Show me an example','How do I open courses?','Do not open courses','Give an example','Explain recursion'])
  assert.equal(navigationIntent(phrase,student,{voice:true}),null,phrase)
})
test('browser speech final results dispatch once, not interim results',()=>{
 let fake,done=[],text=[],error=[]
 class Recognition{constructor(){fake=this}start(){this.onstart()}stop(){this.onend()}abort(){}}
 const session=nativeVoice({lang:'en-IN',onStatus:()=>{},onText:x=>text.push(x),onDone:x=>done.push(x),onError:x=>error.push(x)},{SpeechRecognition:Recognition})
 fake.onresult({results:[Object.assign([{transcript:'Open'}],{isFinal:false})]})
 assert.deepEqual(done,[])
 const lateEnd=fake.onend
 fake.onresult({results:[Object.assign([{transcript:'Open Courses'}],{isFinal:true})]})
 assert.deepEqual(done,['Open Courses'],'final dispatches before onend')
 session.finish()
 lateEnd()
 assert.deepEqual(done,['Open Courses'])
 assert.deepEqual(text,['Open','Open Courses'])
 assert.deepEqual(error,[])
})
test('speech errors are diagnosed, embedded microphone policy is checked',()=>{
 assert.match(voiceError('network'),/connect/)
 assert.match(voiceError('audio-capture'),/microphone/)
 assert.match(microphonePolicy({isSecureContext:true,document:{permissionsPolicy:{allowsFeature:()=>false}}}),/embedded/)
})
test('recorded audio is passed to transcription and microphone track is released',async()=>{
 let stopped=0,received
 class Recorder{
  static isTypeSupported(){return true}
  state='inactive'
  start(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob([new Uint8Array(1000)])});this.onstop()}
 }
 const w={MediaRecorder:Recorder,navigator:{mediaDevices:{getUserMedia:async options=>{
  assert.ok(options.audio);assert.equal(options.video,false)
  return {getTracks:()=>[{stop:()=>stopped++}]}
 }}}}
 const session=await recordVoice({isActive:()=>true,onStatus:()=>{},onError:e=>assert.fail(e),onAudio:b=>received=b},w)
 session.finish()
 assert.ok(stopped)
 assert.equal(received.size,1000)
 const payload=await audioPayload(received)
 assert.equal(payload.mime,'audio/webm')
 assert.equal(Buffer.from(payload.audio,'base64').length,1000)
})
test('Gemini gets audio data, not credentials in payload; empty speech is handled',async()=>{
 const payload={audio:Buffer.alloc(400).toString('base64'),mime:'audio/webm'}
 const env={GEMINI_API_KEY:'private-token',GEMINI_MODEL:'test-model'}
 const fake=answer=>async(url,{headers,body})=>{
  assert.equal(headers['x-goog-api-key'],'private-token')
  assert.ok(!url.includes('private-token')&&!body.includes('private-token'))
  const parsed=JSON.parse(body);assert.equal(parsed.generationConfig.responseMimeType,'application/json');const parts=parsed.contents[0].parts
  assert.deepEqual(parts[1].inlineData,{mimeType:payload.mime,data:payload.audio})
  return Response.json({candidates:[{content:{parts:[{text:answer}]}}]})
 }
 assert.equal(await transcribeAudio(payload,env,fake(JSON.stringify({transcript:'Open Courses'}))),'Open Courses')
 assert.equal(await transcribeAudio(payload,env,fake(JSON.stringify({transcript:''}))),'')
 await assert.rejects(transcribeAudio(payload,env,fake('I cannot access your device settings')), /Invalid transcription/)
 await assert.rejects(transcribeAudio(payload,env,fake(JSON.stringify({transcript:"I can't control your device"}))), /Invalid transcription/)
 assert.equal(voiceSchema.safeParse({...payload,mime:'image/png'}).success,false)
})

test('short voice commands finish after 600ms of actual silence, not time since start',()=>{
 const d=createVoiceDetector()
 for(let t=0;t<200;t+=40)assert.equal(d.sample(.001,t).done,false)
 for(let t=200;t<=1200;t+=40)assert.equal(d.sample(.03,t).done,false)
 assert.equal(d.sample(.001,1760).done,false)
 assert.equal(d.sample(.001,1800).done,true)
})
test('longer speech keeps listening through a short internal pause, configurable pause works',()=>{
 const d=createVoiceDetector()
 for(let t=0;t<=4000;t+=40)assert.equal(d.sample(.04,t).done,false)
 assert.equal(d.sample(.001,4900).done,false)
 assert.equal(d.sample(.03,4930).done,false)
 assert.equal(d.sample(.03,4970).done,false)
 assert.equal(d.sample(.001,5800).done,false)
 assert.equal(d.sample(.001,6100).done,true)
 const slow=createVoiceDetector({silenceMs:1400})
 slow.sample(.04,0);slow.sample(.04,40)
 assert.equal(slow.sample(.001,1100).done,false)
 assert.equal(slow.sample(.001,1450).done,true)
})
test('local recognition is detected without starting microphone; installation is explicit',async()=>{
 class LocalRecognition{
  static async available(opts){assert.equal(opts.processLocally,true);return 'downloadable'}
  static async install(opts){assert.equal(opts.langs[0],'en-IN');return true}
  processLocally=false
 }
 // An experimental browser exposes the property on its prototype.
 Object.defineProperty(LocalRecognition.prototype,'processLocally',{value:false,writable:true})
 assert.equal(await localVoiceAvailability('en-IN',{SpeechRecognition:LocalRecognition}),'downloadable')
 assert.equal(await prepareLocalVoice('en-IN',{SpeechRecognition:LocalRecognition}),true)
 assert.equal(await localVoiceAvailability('en-IN',{}),'unavailable')
})
test('cancellation during permission prompt releases late stream and never creates a recorder',async()=>{
 let resolve,stopped=0,created=0
 const controller=new AbortController()
 const w={
  MediaRecorder:class{static isTypeSupported(){return true}constructor(){created++}},
  navigator:{mediaDevices:{getUserMedia:()=>new Promise(r=>{resolve=r})}}
 }
 const pending=recordVoice({isActive:()=>!controller.signal.aborted,signal:controller.signal,onStatus:()=>{},onAudio:()=>assert.fail('cancelled'),onError:()=>assert.fail('cancelled')},w)
 controller.abort()
 resolve({getTracks:()=>[{stop:()=>stopped++}]})
 assert.equal(await pending,null)
 assert.equal(stopped,1);assert.equal(created,0)
})
test('voice transcription uses model-specific low latency settings, caches successful fallback and never changes chat',async()=>{
 const payload={audio:Buffer.alloc(400).toString('base64'),mime:'audio/webm'}
 const env={GEMINI_API_KEY:'test',GEMINI_MODEL:'obsolete-model'}
 const calls=[]
 const fake=async(url,options)=>{
  calls.push(url)
  if(url.includes('obsolete-model'))return Response.json({error:{message:'model not found'}},{status:404})
  if(url.includes('pageSize'))return Response.json({models:[{name:'models/gemini-3.1-flash-lite',supportedGenerationMethods:['generateContent']}]})
  assert.equal(JSON.parse(options.body).generationConfig.thinkingConfig.thinkingLevel,'minimal')
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({transcript:'Open Courses'})}]}}]})
 }
 assert.equal(await transcribeAudio(payload,env,fake),'Open Courses')
 assert.equal(calls.length,3)
 assert.equal(await transcribeAudio(payload,env,fake),'Open Courses')
 assert.equal(calls.length,4)
 assert.match(calls[3],/gemini-3.1-flash-lite/)
})

test('continuous voice reuses permission and audio context, mutes between turns and closes on stop',async()=>{
 let requests=0,stopped=0,contexts=0,closed=0
 const track={enabled:false,stop(){stopped++}},stream={getTracks:()=>[track],getAudioTracks:()=>[track]}
 const w={AudioContext:class{constructor(){contexts++}async resume(){}async close(){closed++}},navigator:{mediaDevices:{getUserMedia:async()=>{requests++;return stream}}}}
 const pool=createVoiceCapturePool(w)
 for(let i=0;i<3;i++){assert.equal((await pool.acquire()).stream,stream);assert.equal(track.enabled,true);pool.park();assert.equal(track.enabled,false)}
 assert.equal(requests,1);assert.equal(contexts,1);assert.equal(stopped,0)
 pool.close();assert.equal(stopped,1);assert.equal(closed,1)
 await assert.rejects(pool.acquire(),/stopped/)
})
test('closing a continuous session during permission prompt stops late audio',async()=>{
 let resolve,stopped=0
 const pool=createVoiceCapturePool({navigator:{mediaDevices:{getUserMedia:()=>new Promise(r=>{resolve=r})}}})
 const pending=pool.acquire();pool.close();resolve({getTracks:()=>[{stop(){stopped++}}]})
 await assert.rejects(pending,/stopped/);assert.equal(stopped,1)
})

test('interruption requires sustained foreground audio and ignores brief noise',()=>{
 const d=createInterruptionDetector()
 assert.equal(d.sample(.03),false);assert.equal(d.sample(.001),false)
 for(let i=0;i<3;i++)assert.equal(d.sample(.03),false)
 assert.equal(d.sample(.03),true)
 assert.equal(isSpeechEcho('Opened Accessibility Settings.','Opened Accessibility Settings.'),true)
 assert.equal(isSpeechEcho('Increase font size','Opened Accessibility Settings.'),false)
})
test('echo-cancelled local interruption monitor parks microphone and invokes exactly once',async()=>{
 let interrupts=0,parks=0,disconnects=0
 const track={getSettings:()=>({echoCancellation:true})}
 const ctx={state:'running',createAnalyser:()=>({fftSize:1024,getFloatTimeDomainData:a=>a.fill(.04),disconnect(){disconnects++}}),createMediaStreamSource:()=>({connect(){},disconnect(){disconnects++}})}
 const watcher=watchForInterruption({acquire:async()=>({ctx,stream:{getAudioTracks:()=>[track]}}),park(){parks++}},{onInterrupt:()=>interrupts++})
 await new Promise(r=>setTimeout(r,280))
 watcher.stop()
 assert.equal(interrupts,1);assert.equal(parks,1);assert.equal(disconnects,2)
})
test('microphones lacking echo cancellation never monitor AIRA playback',async()=>{
 let unavailable=0,parks=0
 watchForInterruption({acquire:async()=>({ctx:{state:'running'},stream:{getAudioTracks:()=>[{getSettings:()=>({echoCancellation:false})}]}}),park(){parks++}},{onInterrupt:()=>assert.fail('should not interrupt'),onUnavailable:()=>unavailable++})
 await new Promise(r=>setTimeout(r,0))
 assert.equal(unavailable,1);assert.equal(parks,1)
})
test('voice selection prefers a natural voice matching the language',()=>{
 const basic={name:'Basic',lang:'en-IN',localService:true},natural={name:'Microsoft Neerja Natural',lang:'en-IN',localService:true},telugu={name:'Shruti',lang:'te-IN'}
 assert.equal(selectSpeechVoice([basic,telugu,natural],'en-IN'),natural)
 assert.equal(selectSpeechVoice([basic,telugu,natural],'te-IN'),telugu)
})

test('a cancelled microphone acquisition cannot mute a newer continuous turn',async()=>{
 let resolve
 const track={enabled:false,stop(){}},pool=createVoiceCapturePool({navigator:{mediaDevices:{getUserMedia:()=>new Promise(r=>{resolve=r})}}})
 const older=pool.acquire();pool.park()
 const newer=pool.acquire();resolve({getTracks:()=>[track]})
 const old=await older,latest=await newer
 pool.park(old.lease);assert.equal(track.enabled,true)
 pool.park(latest.lease);assert.equal(track.enabled,false);pool.close()
})
