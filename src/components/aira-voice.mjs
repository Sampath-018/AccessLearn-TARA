const errors={
 'not-allowed':'Microphone permission denied. Allow microphone access in the browser and Windows privacy settings. If the sidebar blocks it, open AccessLearn in Chrome or Edge.',
 'service-not-allowed':'This browser blocks its speech service. Enable Gemini AI for recorded dictation, or try Chrome or Edge.',
 'audio-capture':'No usable microphone was found. Check Windows sound input and connect a microphone.',
 'network':'The browser speech service cannot connect. Enable Gemini AI for recorded dictation, or try again online.',
 'no-speech':'No speech was detected. Check the selected microphone, speak clearly, then try again.',
 'language-not-supported':'This speech service does not support the selected language. Try the other language or Gemini AI.',
 'NotAllowedError':'Microphone permission denied. Allow access in browser site permissions and Windows privacy settings. If the sidebar blocks it, open the website in Chrome or Edge.',
 'NotFoundError':'No microphone found. Connect a microphone or select an input device in Windows Sound settings.',
 'NotReadableError':'The microphone could not be opened. Check Windows input settings and close other apps using it.',
 'SecurityError':'The browser has blocked microphone access. Use the website directly in Chrome or Edge.',
}
export const voiceError = code => errors[code]||'Voice input could not start or complete. Try again, or type your message.'
export function microphonePolicy(w=window){
 if(!w.isSecureContext)return 'Microphone access requires HTTPS or a localhost address.'
 const policy=w.document.permissionsPolicy||w.document.featurePolicy
 if(policy?.allowsFeature && !policy.allowsFeature('microphone'))return 'This embedded browser blocks microphone access. Open AccessLearn directly in Chrome or Edge.'
 return ''
}
export const voiceTiming=Object.freeze({silenceMs:600,longSilenceMs:1100,initialWaitMs:6500,maxMs:30000,pollMs:40})
export async function localVoiceAvailability(lang,w=window){
 const SR=w.SpeechRecognition||w.webkitSpeechRecognition
 if(typeof SR?.available!=='function'||!('processLocally' in SR.prototype))return 'unavailable'
 try{return await SR.available({langs:[lang],processLocally:true,quality:'dictation'})}catch{return 'unavailable'}
}
export async function prepareLocalVoice(lang,w=window){
 const SR=w.SpeechRecognition||w.webkitSpeechRecognition
 if(typeof SR?.install!=='function')return false
 try{return await SR.install({langs:[lang],processLocally:true,quality:'dictation'})}catch{return false}
}
// Final results are dispatched immediately; interim results are display-only.
export function nativeVoice({lang,local=false,onStatus,onText,onDone,onError},w=window){
 const SR=w.SpeechRecognition||w.webkitSpeechRecognition
 if(!SR){onError('Browser speech recognition is unavailable. Enable Gemini AI or open Chrome or Edge.');return null}
 const r=new SR()
 let active=true,final='',interim='',timer,closing=false
 const cleanup=()=>{
  active=false;clearTimeout(timer)
  for(const name of ['onstart','onaudiostart','onspeechstart','onresult','onerror','onend'])r[name]=null
 }
 const finish=()=>{if(active&&!closing){closing=true;try{r.stop()}catch{cleanup();onError(voiceError(''))}}}
 const cancel=()=>{if(!active)return;cleanup();try{r.abort()}catch{}}
 const deliver=()=>{const words=final.trim();cleanup();try{r.abort()}catch{};words?onDone(words):onError(voiceError('no-speech'),'no-speech')}
 r.lang=lang;r.continuous=false;r.interimResults=true
 if(local)r.processLocally=true
 r.onstart=()=>{if(active)onStatus('Listening. Speak a question or navigation command.')}
 r.onaudiostart=()=>{if(active)onStatus('Microphone connected. Listening.')}
 r.onspeechstart=()=>{if(active)onStatus('Speech detected. Listening.')}
 r.onresult=e=>{
  if(!active)return
  final='';interim=''
  for(const result of Array.from(e.results)){
   if(result.isFinal)final+=' '+result[0].transcript
   else interim+=' '+result[0].transcript
  }
  onText((final+interim).trim())
  if(final.trim()&&!interim.trim())deliver()
 }
 r.onerror=e=>{if(active){cleanup();onError(voiceError(e.error),e.error)}}
 r.onend=()=>{if(active)deliver()}
 try{r.start();if(active)timer=setTimeout(finish,voiceTiming.maxMs)}catch(e){cleanup();onError(voiceError(e.name),e.name);return null}
 return {finish,cancel}
}

// Track actual speech using a rolling noise floor and hysteresis. Short pauses
// end short commands quickly, but longer utterances receive more pause time.
export function createVoiceDetector({silenceMs=voiceTiming.silenceMs,longSilenceMs=voiceTiming.longSilenceMs,initialWaitMs=voiceTiming.initialWaitMs}={}){
 let floor=.001,firstVoice=null,lastVoice=null,voicedFrames=0
 return {
  sample(rms,elapsed){
   const threshold=Math.max(.003,floor*(voicedFrames>=2?1.8:2.8))
   if(rms>=threshold){
    voicedFrames=Math.min(4,voicedFrames+1)
    if(voicedFrames>=2){firstVoice??=elapsed;lastVoice=elapsed}
   }else{
    voicedFrames=Math.max(0,voicedFrames-1)
    // Update the floor slowly, only when not hearing voice.
    floor=Math.min(.01,floor*.96+rms*.04)
   }
   const heard=firstVoice!==null
   const pause=heard&&lastVoice-firstVoice>2400?Math.max(silenceMs,longSilenceMs):silenceMs
   return {heard,done:heard?elapsed-lastVoice>=pause:elapsed>=initialWaitMs,reason:heard?'speech':'timeout'}
  }
 }
}
const captureOptions={audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false}
 function audioContext(w){
  const Audio=w.AudioContext||w.webkitAudioContext
  if(Audio)try{const ctx=new Audio();ctx.resume().catch(()=>{});return ctx}catch{}
 }
 // Reuse the explicitly authorized microphone ONLY in continuous conversation.
 // Mute between turns and release completely on stop, close, hide or failure.
 export function createVoiceCapturePool(w=window){
  let stream,ctx,pending,closed=false,generation=0
  const enable=on=>{for(const track of stream?.getAudioTracks?.()||stream?.getTracks()||[])track.enabled=on}
  return {
   async acquire(){
    if(closed)throw new Error('Voice conversation stopped.')
    const lease=++generation
    if(!pending){
     ctx=audioContext(w)
     pending=w.navigator.mediaDevices.getUserMedia(captureOptions).then(s=>{
      if(closed){s.getTracks().forEach(t=>t.stop());throw new Error('Voice conversation stopped.')}
      stream=s;return {stream,ctx}
     })
    }
    const resources=await pending
    if(closed)throw new Error('Voice conversation stopped.')
    if(lease===generation)enable(true);return {...resources,lease}
   },
   park(lease){if(lease!==undefined&&lease!==generation)return;generation++;enable(false)},
   close(){if(closed)return;closed=true;stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{})}
  }
 }
 // Standalone recordings release all resources. Continuous mode parks them.
export async function recordVoice({onStatus,onAudio,onError,isActive,signal,silenceMs=voiceTiming.silenceMs,pool},w=window){
 const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(m=>w.MediaRecorder?.isTypeSupported(m))
 if(!mime||!w.navigator.mediaDevices?.getUserMedia)throw new Error('This browser cannot record audio. Try Chrome or Edge.')
 let stream,rec,ctx,timer,monitor,active=true,finishing=false,released=false,started=0,announced=false,source,analyser,timedOut=false,lease
 const chunks=[],detector=createVoiceDetector({silenceMs})
 const release=()=>{
  if(released)return;released=true
  signal?.removeEventListener('abort',cancel);clearTimeout(timer);clearInterval(monitor);try{source?.disconnect();analyser?.disconnect()}catch{};if(pool)pool.park(lease);else{stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{})}
 }
 const detach=()=>{if(rec)rec.ondataavailable=rec.onstop=rec.onerror=null}
 const cancel=()=>{if(!active)return;active=false;detach();if(rec?.state==='recording')rec.stop();release()}
 signal?.addEventListener('abort',cancel,{once:true})
 try{
  if(signal?.aborted){cancel();return null}
  if(pool){({stream,ctx,lease}=await pool.acquire())}else{ctx=audioContext(w);stream=await w.navigator.mediaDevices.getUserMedia(captureOptions)}
  if(!active){if(pool)pool.park(lease);else stream.getTracks().forEach(t=>t.stop());return null}
  if(!isActive()){cancel();return null}
  rec=new w.MediaRecorder(stream,{mimeType:mime,audioBitsPerSecond:32000})
  rec.ondataavailable=e=>{if(active&&e.data.size)chunks.push(e.data)}
  rec.onerror=()=>{if(active){cancel();onError('Audio recording failed. Check your microphone and try again.')}}
  rec.onstop=()=>{
   release();detach()
   if(!active)return
   active=false
   const blob=new Blob(chunks,{type:mime==='audio/mp4'?'audio/mp4':mime.split(';')[0]})
   if(timedOut){onError(voiceError('no-speech'),'no-speech');return}
   if(!blob.size||blob.size<300){onError(voiceError('no-speech'),'no-speech');return}
   if(blob.size>1000000){onError('Recording too long. Try a shorter command.');return}
   onAudio(blob)
  }
  const finish=()=>{
   if(active&&!finishing&&rec.state==='recording'){
    finishing=true;clearInterval(monitor);clearTimeout(timer);rec.stop()
   }
  }
  rec.start();started=Date.now()
  onStatus('Listening. Speak now, then pause or tap Stop.')
  timer=setTimeout(finish,voiceTiming.maxMs)
  if(ctx)try{
   analyser=ctx.createAnalyser();analyser.fftSize=1024
   source=ctx.createMediaStreamSource(stream);source.connect(analyser)
   const samples=new Float32Array(analyser.fftSize)
   monitor=setInterval(()=>{
    if(!active||finishing||ctx.state!=='running')return
    analyser.getFloatTimeDomainData(samples)
    let sum=0;for(const v of samples)sum+=v*v
    const rms=Math.sqrt(sum/samples.length)
    const result=detector.sample(rms,Date.now()-started)
    if(result.heard&&!announced){announced=true;onStatus('Voice detected. Listening.')}
    if(result.done){timedOut=result.reason==='timeout';finish()}
   },voiceTiming.pollMs)
  }catch{/* stop remains available if metering is unsupported */}
  return {finish,cancel}
 }catch(e){cancel();throw e}
}
export async function audioPayload(blob){
 const bytes=new Uint8Array(await blob.arrayBuffer())
 let binary=''
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return {audio:btoa(binary),mime:blob.type}
}

 // An on-device, echo-cancelled energy monitor; it never records or
 // uploads speaker audio. Require sustained foreground sound before barge-in.
 export function createInterruptionDetector(){
  let frames=0
  return {sample(rms){frames=rms>=.014?frames+1:0;return frames>=4}}
 }
 export function watchForInterruption(pool,{onInterrupt,onUnavailable=()=>{}}){
  let live=true,source,analyser,timer,acquired=false,lease
  const stop=()=>{
   if(!live)return
   live=false;clearInterval(timer)
   try{source?.disconnect();analyser?.disconnect()}catch{}
   if(acquired)pool.park(lease)
  }
  ;(async()=>{
   try{
    const resources=await pool.acquire(),{stream,ctx}=resources;lease=resources.lease
    acquired=true
    if(!live){pool.park(lease);return}
    // Automatic interruption is unsafe without confirmed echo suppression.
    if(!ctx||ctx.state!=='running'||stream.getAudioTracks?.()[0]?.getSettings?.().echoCancellation!==true){
     stop();onUnavailable();return
    }
    analyser=ctx.createAnalyser();analyser.fftSize=1024
    source=ctx.createMediaStreamSource(stream);source.connect(analyser)
    const samples=new Float32Array(analyser.fftSize),detector=createInterruptionDetector()
    timer=setInterval(()=>{
     if(!live)return
     analyser.getFloatTimeDomainData(samples)
     let sum=0;for(const x of samples)sum+=x*x
     if(detector.sample(Math.sqrt(sum/samples.length))){stop();onInterrupt()}
    },40)
   }catch{if(live){stop();onUnavailable()}}
  })()
  return {stop}
 }
 // Prefer clear, natural voices already provided by the device/browser.
 export function selectSpeechVoice(voices,lang){
  const language=lang.split('-')[0].toLowerCase()
  const known=language==='te'?/\b(?:Shruti|Sruthi)\b/i:/\b(?:Neerja|Heera|Zira|Aria|Jenny|Samantha|Victoria|Susan|Hazel|Ava|Karen|Moira|Sonia|Libby|Michelle|Veena|Serena|Tessa|Female)\b/i
   return [...voices].filter(v=>known.test(v.name)&&! /\bmale\b/i.test(v.name)&&v.lang?.toLowerCase().split('-')[0]===language).sort((a,b)=>{
   const score=v=>(v.lang?.toLowerCase()===lang.toLowerCase()?5:0)+(/natural|neural|premium|enhanced|google/i.test(v.name||'')?8:0)+(v.localService?2:0)+(v.default?1:0)
   return score(b)-score(a)
  })[0]
 }
 // An additional guard against synthesizer echo becoming a real command.
 export function isSpeechEcho(transcript,spoken){
  const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim()
  const a=clean(transcript),b=clean(spoken)
  if(!a||!b)return false
  return a===b||(a.split(' ').length>=3&&(' '+b+' ').includes(' '+a+' '))
 }
