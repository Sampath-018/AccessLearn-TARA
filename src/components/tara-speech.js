import {api} from '../services/api'
import {selectSpeechVoice} from './aira-voice.mjs'
import {detectLanguage,spokenIdentity,speechLocale} from '../../shared/tara-language.mjs'
let current,allowCloud=false
const pinned=new Map()
export function configureSpeech(enabled){allowCloud=enabled}
async function femaleVoice(locale){
 const synth=window.speechSynthesis
 if(!synth||!window.SpeechSynthesisUtterance)return
 if(!synth.getVoices?.().length&&synth.addEventListener)await new Promise(resolve=>{
  const done=()=>{clearTimeout(timer);synth.removeEventListener('voiceschanged',done);resolve()}
  const timer=setTimeout(done,1300);synth.addEventListener('voiceschanged',done)
 })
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
  const voice=await femaleVoice(speechLocale(language))
  if(current!==session)return
  timer=setTimeout(()=>end(true),Math.max(30000,spoken.length*180/rate+15000))
  if(voice&&!(language==='mixed'&&allowCloud)){
   u=new SpeechSynthesisUtterance(spoken);u.voice=voice;u.lang=voice.lang;u.rate=rate
   u.onend=()=>end();u.onerror=()=>end(true)
   window.speechSynthesis.speak(u);started?.();return
  }
  if(!allowCloud)return end(true)
  const result=await api('/aira/speak',{method:'POST',body:{text:spoken,language},signal:controller.signal})
  if(current!==session)return
  if(result.mime!=='audio/wav'||!result.audio)return end(true)
  url=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.audio),c=>c.charCodeAt(0))],{type:'audio/wav'}))
  audio=new Audio(url);audio.playbackRate=rate;audio.onended=()=>end();audio.onerror=()=>end(true);audio.onplaying=started
  await audio.play()
 }
 start().catch(()=>end(true))
 return session
}
