import {api} from '../services/api'
import {selectSpeechVoice} from './aira-voice.mjs'
import {detectLanguage,spokenIdentity,speechLocale} from '../../shared/tara-language.mjs'
let current,allowCloud=false
const pinned=new Map()
let voiceLoading
export function configureSpeech(enabled){allowCloud=enabled}
let liveContext
export function warmLiveAudio(){
 const Context=window.AudioContext||window.webkitAudioContext
 if(!Context)return false
 try{if(!liveContext||liveContext.state==='closed')liveContext=new Context();if(liveContext.state==='suspended')liveContext.resume().catch(()=>{});return true}catch{return false}
}
export function closeLiveAudio(){const ctx=liveContext;liveContext=null;ctx?.close().catch(()=>{})}

// Play PCM from Gemini Live as it arrives. A single queue protects ordering,
// does not wait for the completed response, and is stopped on interruption.
export function narrateLive({rate=1,started,done,failed}){
 current?.cancel(true)
 const ctx=liveContext,playing=new Set();let endTime=0,finished=false,active=true,announced=false,cleanupTimer
 const session={
  push(data){
   if(!active)return
   try{
    if(!ctx||ctx.state!=='running')throw Error('Audio playback needs permission')
    const binary=atob(data);if(!binary.length||binary.length%2)throw Error('Invalid PCM')
    const buffer=ctx.createBuffer(1,binary.length/2,24000),samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++){let v=binary.charCodeAt(i*2)|(binary.charCodeAt(i*2+1)<<8);if(v>=32768)v-=65536;samples[i]=v/32768}
    const source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=rate;source.connect(ctx.destination)
    const at=Math.max(endTime,ctx.currentTime+.025);endTime=at+buffer.duration/rate
    playing.add(source);source.onended=()=>{playing.delete(source);source.disconnect();checkDone()};source.start(at)
    if(!announced){announced=true;started?.()}
   }catch{session.cancel();failed?.('Live audio could not play. Try the normal female voice mode.')}
  },
  finish(){if(!active)return;finished=true;checkDone();if(active)cleanupTimer=setTimeout(()=>{session.cancel();failed?.('Live audio playback timed out.')},Math.max(1500,(endTime-(ctx?.currentTime||0))*1000+3000))},
  cancel(){if(!active)return;active=false;clearTimeout(cleanupTimer);if(current===session)current=null;for(const source of playing){source.onended=null;try{source.stop()}catch{};try{source.disconnect()}catch{}}playing.clear()},
 }
 function checkDone(){if(active&&finished&&!playing.size){session.cancel();done?.()}}
 current=session;return session
}
export function warmSpeech(){
 const synth=window.speechSynthesis
 if(!synth?.getVoices||synth.getVoices().length||!synth.addEventListener)return Promise.resolve()
 if(!voiceLoading)voiceLoading=new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);synth.removeEventListener('voiceschanged',done);voiceLoading=null;resolve()}
  const timer=setTimeout(done,1300);synth.addEventListener('voiceschanged',done)
 })
 return voiceLoading
}
async function femaleVoice(locale){
 const synth=window.speechSynthesis
 if(!synth||!window.SpeechSynthesisUtterance)return
 await warmSpeech()
 const voices=synth.getVoices?.()||[]
 const voice=voices.find(v=>v.name===pinned.get(locale)&&v.lang.startsWith(locale.slice(0,2)))||selectSpeechVoice(voices,locale)
 if(voice)pinned.set(locale,voice.name)
 return voice
}
export function narrate(text,{language=detectLanguage(text),rate=1,started,done,failed,cancelled}){
 current?.cancel(true)
 const controller=new AbortController(),spoken=spokenIdentity(text,language)
 let audio,url,u,timer
 const session={
  cancel(replaced=false){
   if(current!==session)return
   current=null;clearTimeout(timer);controller.abort()
   if(audio){audio.onplaying=audio.onended=audio.onerror=null;audio.pause()}
   if(url)URL.revokeObjectURL(url)
   if(u){u.onend=u.onerror=null;window.speechSynthesis.cancel()}
   if(replaced)cancelled?.()
  },
  pause(){if(current===session){clearTimeout(timer);if(audio)audio.pause();else if(u)window.speechSynthesis.pause()}},
  resume(){if(current===session){if(audio)audio.play().catch(()=>end(true));else if(u)window.speechSynthesis.resume()}}
 }
 current=session
 function end(error=false){
  if(current!==session)return
  session.cancel()
  if(error)failed('Female '+(language==='en'?'English':'Telugu')+' speech unavailable. Install a matching voice or enable Gemini speech.')
  else done()
 }
 async function start(){
  // Mixed Romanized Telugu needs the multilingual voice. Do not wait for
  // browser voice enumeration when that route is already known.
  const voice=language==='mixed'&&allowCloud?null:await femaleVoice(speechLocale(language))
  if(current!==session)return
  timer=setTimeout(()=>end(true),Math.max(30000,spoken.length*180/rate+15000))
  if(voice){
   u=new SpeechSynthesisUtterance(spoken);u.voice=voice;u.lang=voice.lang;u.rate=rate
   u.onend=()=>end();u.onerror=()=>end(true)
   window.speechSynthesis.speak(u);started?.();return
  }
  if(!allowCloud)return end(true)
  // The service bounds each speech request to 1800 characters. Split long
  // answers at natural boundaries and keep one sequential female voice.
  const chunks=[];let remaining=spoken
  while(remaining.length>1550){let cut=Math.max(remaining.lastIndexOf('. ',1550)+1,remaining.lastIndexOf('\n',1550));if(cut<700)cut=remaining.lastIndexOf(' ',1550);if(cut<1)cut=1550;chunks.push(remaining.slice(0,cut).trim());remaining=remaining.slice(cut).trim()}
  if(remaining)chunks.push(remaining)
  async function playChunk(index){
   const result=await api('/aira/speak',{method:'POST',body:{text:chunks[index],language},signal:controller.signal})
   if(current!==session)return
   if(result.mime!=='audio/wav'||!result.audio)return end(true)
   if(url)URL.revokeObjectURL(url)
   url=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.audio),c=>c.charCodeAt(0))],{type:'audio/wav'}))
   audio=new Audio(url);audio.playbackRate=rate;audio.onended=()=>{if(index+1===chunks.length)end();else if(current===session)playChunk(index+1).catch(()=>end(true))};audio.onerror=()=>end(true);audio.onplaying=index===0?started:null
   await audio.play()
  }
  await playChunk(0)
 }
 start().catch(()=>end(true))
 return session
}
