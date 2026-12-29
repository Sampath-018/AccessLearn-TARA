import {localVoiceAvailability,prepareLocalVoice,microphonePolicy,voiceError} from './aira-voice.mjs'
export function wakePhrase(text){
 if(/^tara[, ]+start listening[.!?]?$/i.test(String(text).trim()))return {command:""}
 const m=String(text).trim().match(/^(?:hey|hi|hello|\u0c39\u0c47)\s*[, ]*?(?:tara|taara|\u0c24\u0c3e\u0c30\u0c3e)(?=$|[\s,.!?])[,.!?\s]*(.*)$/iu)
 return m?{command:m[1].trim()}:null
}
// Remote browser recognition requires separate explicit consent.
export function createWakeListener({onWake,onStatus,onError,remote=false,install=false,window:w=window}){
 let active=true,r,timer,watchdog,lang="en-IN",failures=0
 const clear=()=>{clearTimeout(watchdog);const old=r;r=null;if(old){old.onaudiostart=old.onresult=old.onerror=old.onend=old.onstart=null;try{old.abort()}catch{}}}
 const stop=()=>{active=false;clearTimeout(timer);clear()}
 function fail(message){if(!active)return;stop();onError(message)}
 function start(){
  if(!active||w.document.hidden)return stop()
  const SR=w.SpeechRecognition||w.webkitSpeechRecognition
  try{
   r=new SR();r.lang=lang;if(!remote)r.processLocally=true;r.continuous=true;r.interimResults=false
   const session=r
      let connected=false
   const ready=()=>{if(r!==session||connected)return;connected=true;clearTimeout(watchdog);onStatus('Standby: say Hey TARA.');watchdog=setTimeout(()=>{failures=0},10000)}
   watchdog=setTimeout(()=>{if(r===session)fail('Microphone did not start. Check site permission and your input device.')},15000)
   r.onstart=()=>{if(r===session)onStatus('Starting microphone. Allow microphone access if prompted.')}
   r.onaudiostart=ready
   const reconnect=()=>{if(r!==session||!active)return;clear();if(++failures>4)return fail('Wake recognition disconnected. Use Start voice conversation.');onStatus('Reconnecting wake recognition.');timer=setTimeout(start,300*failures)}
   r.onresult=e=>{if(r!==session)return;for(const result of Array.from(e.results).slice(e.resultIndex||0)){
    if(!result.isFinal)continue
    ready();failures=0
    const match=wakePhrase(result[0].transcript)
    if(match){stop();onWake(match.command);break}
   }}
   r.onerror=e=>{if(r!==session)return;if(['no-speech','aborted','network'].includes(e.error))return reconnect();fail(voiceError(e.error))}
   r.onend=reconnect
   r.start()
  }catch(e){fail(voiceError(e.name))}
 }
 async function arm(){
  const policy=microphonePolicy(w);if(policy)return fail(policy)
  if(remote){if(!w.SpeechRecognition&&!w.webkitSpeechRecognition)return fail('Browser recognition unavailable. Use the manual microphone with Gemini.');return start()}
  let pack
  for(const candidate of ['en-IN','en-US','en-GB']){
   const status=await localVoiceAvailability(candidate,w);if(!active)return
   if(status==='available'){lang=candidate;return start()}
   if(status==='downloadable')pack??=candidate
  }
  if(pack&&install){onStatus('Installing local speech pack.');if(await prepareLocalVoice(pack,w)&&active&&await localVoiceAvailability(pack,w)==='available'){lang=pack;return start()}}
  fail('No on-device wake recognition ready. Enable Hey TARA to try installing a language pack, or choose browser wake listening or manual conversation.')
 }
 return {arm,stop}
}

