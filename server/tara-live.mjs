// Server-only Gemini Live Bidi connection; no credential ever enters the
// browser. The session is scoped to a single authorized conversational turn.
import {recentContext} from '../shared/tara-conversation.mjs'
import {assertSafeCloudText} from '../shared/tara-privacy.mjs'

const endpoint='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent'
const maxAudioBytes=6*1024*1024
export function generateLiveReply({question,docs=[],history=[],instruction,env=process.env,signal,onText,onAudio,Socket=globalThis.WebSocket,setupMs=8000,turnMs=35000}){
 return new Promise((resolve,reject)=>{
    try{assertSafeCloudText(question,...history.flatMap(e=>[e.question,e.answer]),...docs.flatMap(d=>[d.title,d.body]))}catch(error){return reject(error)}
  if(!env.GEMINI_API_KEY||!Socket)return reject(new Error('Live voice is unavailable'))
  if(signal?.aborted)return reject(signal.reason||new Error('Cancelled'))
  // The user may choose a compatible model on their own server. Never accept
  // a model, endpoint or key from a browser request.
  const model=env.GEMINI_LIVE_MODEL||'gemini-live-1'
  if(!/^[a-z0-9.-]{1,100}$/.test(model))return reject(new Error('Invalid Live model configuration'))
  const start=performance.now();let firstText,firstAudio,bytes=0,answer='',finished=false,ready=false,timer,socket
  const fail=()=>settle(new Error('Gemini Live voice unavailable'))
  const abort=()=>settle(signal.reason||new Error('Cancelled'))
  function settle(error){
   if(finished)return;finished=true;clearTimeout(timer);signal?.removeEventListener('abort',abort)
   if(socket){socket.onopen=socket.onmessage=socket.onerror=socket.onclose=null;try{socket.close()}catch{}}
   if(error)return reject(error)
   resolve({answer:answer.trim(),latency:{firstTextMs:firstText===undefined?null:Math.round(firstText-start),firstAudioMs:Math.round(firstAudio-start),totalMs:Math.round(performance.now()-start)}})
  }
  const send=message=>socket.send(JSON.stringify(message))
  try{
   // Google's documented raw WebSocket authentication uses a key parameter.
   // This private server connection URL is never logged or returned to clients.
   socket=new Socket(endpoint+'?key='+encodeURIComponent(env.GEMINI_API_KEY));socket.binaryType='arraybuffer'
   signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(fail,setupMs)
   socket.onerror=fail;socket.onclose=fail
   socket.onopen=()=>{try{send({setup:{model:'models/'+model,generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:'Kore'}}}},systemInstruction:{parts:[{text:instruction+' Speak in a friendly, concise style. Say your name Tara (\u0c24\u0c3e\u0c30\u0c3e) as a word. Do not invent executed website actions or request credentials. Respond in the current language.'}]},outputAudioTranscription:{}}})}catch{fail()}}
   socket.onmessage=event=>{
    if(finished)return
    try{
     const message=JSON.parse(typeof event.data==='string'?event.data:Buffer.from(event.data).toString('utf8'))
     if(message.error||message.toolCall)throw Error('Unexpected Live response')
     if(message.setupComplete!==undefined&&!ready){
      ready=true;clearTimeout(timer);timer=setTimeout(fail,turnMs)
      const text=JSON.stringify({query:question,history:recentContext(history),passages:docs.map(({title,body})=>({title,body}))})
      send({clientContent:{turns:[{role:'user',parts:[{text}]}],turnComplete:true}})
     }
     const content=message.serverContent
     if(!content)return
     if(content.interrupted)throw Error('Live response interrupted')
     const transcript=content.outputTranscription?.text
     if(typeof transcript==='string'&&transcript){
      firstText??=performance.now();const delta=transcript.slice(0,Math.max(0,4500-answer.length));answer+=delta;if(delta)onText(delta)
     }
     for(const part of content.modelTurn?.parts||[]){
      if(part.thought||!part.inlineData)continue
      const {mimeType,data}=part.inlineData
      if(!/^audio\/pcm(?:;\s*rate=24000)?$/i.test(mimeType||'')||typeof data!=='string'||data.length>512000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('Invalid Live audio')
      const pcm=Buffer.from(data,'base64');if(!pcm.length||pcm.length%2)throw Error('Invalid PCM sample')
      bytes+=pcm.length;if(bytes>maxAudioBytes)throw Error('Live audio limit')
      firstAudio??=performance.now();onAudio(data)
     }
     if((content.turnComplete&&content.interactionStatus!=='IN_PROGRESS')||content.interactionStatus==='IDLE'){
      if(!answer.trim()||!bytes)throw Error('Incomplete Live reply')
      settle()
     }
    }catch{fail()}
   }
  }catch{fail()}
 })
}
