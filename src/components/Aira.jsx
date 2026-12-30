import {narrate,configureSpeech,warmSpeech,warmLiveAudio,narrateLive,closeLiveAudio} from './tara-speech'
import {useState,useRef,useEffect,useLayoutEffect} from 'react'
import {useNavigate,useLocation,Link} from 'react-router-dom'
import {AudioLines, X, Mic, Square, Send, Volume2, Trash2, BookOpen, ArrowUpRight, Sparkles, Compass, ArrowRight, GraduationCap} from 'lucide-react'
import {api} from '../services/api'
import {store} from '../store'
import {planActions} from './aira-actions.mjs'
import {createAiraRuntime} from './aira-runtime'
import {microphonePolicy,nativeVoice,recordVoice,audioPayload,voiceError,localVoiceAvailability,prepareLocalVoice,voiceTiming,createVoiceCapturePool,watchForInterruption,selectSpeechVoice,isSpeechEcho} from './aira-voice.mjs'
import {createWakeListener} from './tara-wake.mjs'
import {readingChunks,intentChoices,likelyAppIntent} from './tara-context'
import AiraVoicePanel from './AiraVoicePanel.jsx'
import {detectLanguage,spokenIdentity,speechLocale,localizedControlReply,TARA_EXPANSION,canonicalLocalCommand} from '../../shared/tara-language.mjs'
import {MAX_EXCHANGES,rememberExchange,contextualPreference} from '../../shared/tara-conversation.mjs'
import {containsCredential,credentialWarning} from '../../shared/tara-privacy.mjs'
import './aira.css'

export default function Aira({user}){
 const [open,show]=useState(false),[draft,type]=useState(''),[messages,set]=useState([])
 const [studioContext,setStudioContext]=useState(null)
 const [listening,hear]=useState(false),[provider,configure]=useState(null),[cloud,enable]=useState(false)
 const history=useRef([]),lastLanguage=useRef('en')
 const lastVerifiedStep=useRef(null)
 const [partial,setPartial]=useState('')
 const [liveAvailable,setLiveAvailable]=useState(false),[liveVoice,setLiveVoice]=useState(false)
 const [voicePreparing,setVoicePreparing]=useState(false)
 const [checking,check]=useState(true)
 const mounted=useRef(true)
 function chooseAI(on){
   reset()
   set([])
   lastLanguage.current='en'
   history.current=[]
   lastVerifiedStep.current=null
   if(!on){setLiveVoice(false);closeLiveAudio()}
   enable(on)
   try{sessionStorage.setItem('tara:'+user.id+':'+provider,on?'yes':'no')}catch{}
 }
 const [busy,wait]=useState(false),[speaking,play]=useState(false),[lang,language]=useState('auto')
 const [notice,notify]=useState(''),[automatic,auto]=useState(false),[transcribing,transcribe]=useState(false)
 const local=useRef({lang:null,status:"unavailable"}),[localStatus,setLocalStatus]=useState("unavailable"),[pauseMs,setPauseMs]=useState(voiceTiming.silenceMs)
 const nativeFallback=useRef(null)
 const rec=useRef(),utterance=useRef(),feed=useRef(),input=useRef(),trigger=useRef(),pending=useRef()
 const {pathname}=useLocation(),navigate=useNavigate()
 const pathRef=useRef(pathname),navRef=useRef(navigate),runtime=useRef(null)
 useLayoutEffect(()=>{pathRef.current=pathname;navRef.current=navigate;runtime.current?.observePath(pathname)},[pathname,navigate])
 if(!runtime.current)runtime.current=createAiraRuntime({path:()=>pathRef.current,navigate:p=>navRef.current(p)})
 const autoCloud=lang==='auto'&&cloud&&provider==='Gemini'
 const nativeLang=lang==='auto'?speechLocale(lastLanguage.current):lang
 const capturePool=useRef(null),interruptWatch=useRef(null),playbackTimer=useRef(null),mutedRef=useRef(false),voices=useRef([]),spokenRef=useRef('')
 const wake=useRef(null),reading=useRef(null),askLatest=useRef(null),[wakeState,setWakeState]=useState(false),[readingStatus,setReadingStatus]=useState('')
 function disarmWake(){wake.current?.stop();wake.current=null;setWakeState(false)}
 const wakeKey='tara-wake-v2:'+(user?.id||'guest'),[wakeNotice,setWakeNotice]=useState(''),armLatest=useRef()
 function rememberWake(mode){try{if(mode)localStorage.setItem(wakeKey,mode);else localStorage.removeItem(wakeKey)}catch{}}
 function arm(mode='local',explicit=false){
  if(!mounted.current||wake.current||loop.current||pending.current||rec.current||utterance.current||document.hidden)return
  const status=m=>{setWakeNotice(m);notify(m)}
  setWakeState(true);status('Initializing wake recognition. Microphone permission may be required.')
  const listener=createWakeListener({remote:mode==='browser',install:explicit,onStatus:m=>{if(wake.current!==listener)return;if(m.startsWith('Standby'))rememberWake(mode);status(m)},
   onError:m=>{if(wake.current!==listener)return;disarmWake();rememberWake(null);status(m);show(true)},
   onWake:command=>{if(wake.current!==listener)return;disarmWake();loop.current=true;setContinuous(true);show(true);const greeting="Hello! I'm here. How can I help you?";set(ms=>[...ms.slice(-29),{answer:greeting,mode:'TARA activated'}]);speak(greeting,'en',command?()=>askLatest.current?.(command,{voice:true}):undefined)}
  });wake.current=listener;listener.arm()
 }
 armLatest.current=arm
 function toggleWake(){if(wake.current){rememberWake(null);disarmWake();notify('Wake-word listening stopped.');return}arm('local',true)}
 useEffect(()=>{if(checking)return;function resume(){if(!document.hidden){try{const mode=localStorage.getItem(wakeKey);if(mode==='local'||mode==='browser')armLatest.current(mode)}catch{}}}resume();document.addEventListener('visibilitychange',resume);return()=>document.removeEventListener('visibilitychange',resume)},[checking,wakeKey])
 const [muted,setMuted]=useState(false),[bargeIn,setBargeIn]=useState(false)
 const loop=useRef(false),restartTimer=useRef(null),micLatest=useRef(null),confirmRef=useRef(null)
 const [continuous,setContinuous]=useState(false),[confirmation,setConfirmation]=useState(null),[undoAvailable,setUndoAvailable]=useState(false)
 function endLoop(){loop.current=false;interruptWatch.current?.stop();interruptWatch.current=null;capturePool.current?.close();capturePool.current=null;clearTimeout(restartTimer.current);mutedRef.current=false;setMuted(false);setBargeIn(false);setContinuous(false)}
 function nextTurn(delay=150){
  clearTimeout(restartTimer.current)
  if(!mounted.current||!loop.current||mutedRef.current||document.hidden)return
  restartTimer.current=setTimeout(()=>{
   if(!mounted.current||!loop.current||mutedRef.current||document.hidden)return
   if(pending.current||utterance.current||rec.current){nextTurn();return}
   micLatest.current?.()
  },delay)
 }
 function toggleConversation(){
  if(liveVoice)warmLiveAudio()
  disarmWake()
  if(loop.current){rememberWake(null);reset();notify('Voice conversation stopped.');return}
  loop.current=true;mutedRef.current=false;setMuted(false);setContinuous(true);notify('')
  if(!rec.current)microphone()
 }
 function toggleMute(){
  if(!loop.current)return
  const on=!mutedRef.current;mutedRef.current=on;setMuted(on)
  if(on){clearTimeout(restartTimer.current);interruptWatch.current?.stop();interruptWatch.current=null;setBargeIn(false);stopMic();capturePool.current?.park();type('');notify('Microphone muted.')}
  else{notify('');nextTurn(0)}
 }
 function interrupt(){
  if(!loop.current||mutedRef.current||!utterance.current)return
  const previous=spokenRef.current
  const task=pending.current
  if(task){task.abort();pending.current=null;setPartial('');wait(false);quiet();notify('Listening to your interruption.');clearTimeout(restartTimer.current);restartTimer.current=setTimeout(()=>micLatest.current?.({interrupted:previous}),80);return}
  quiet();notify('Listening to your interruption.');micLatest.current?.({interrupted:previous})
 }
 function cancelTask(){if(rec.current){stopMic();notify('Voice processing cancelled.');nextTurn(0);return}const task=pending.current;if(task){task.abort();pending.current=null;quiet();setPartial('');wait(false);notify('Task cancelled. Changes already completed remain in effect.');nextTurn(0)}else{quiet();notify('Reading paused.');nextTurn(0)}}
 useEffect(()=>{
  if(!continuous||!busy||muted||speaking||!capturePool.current)return
  const task=pending.current
  const monitor=watchForInterruption(capturePool.current,{onInterrupt:()=>{if(task&&pending.current===task)cancelTask()}})
  return ()=>monitor.stop()
 },[busy,continuous,muted,speaking])
 function clearConfirmation(){confirmRef.current=null;setConfirmation(null)}
 const lesson=pathname.match(/^\/student\/lessons\/([\da-f-]{36})$/i)?.[1]
 const admin=user?.role==='admin'
 const shortcuts=lesson?[cloud&&provider?'Summarize this lesson':'Find lesson text','Read lesson','My quizzes']:['Explore courses','Tell me something interesting',user?'My dashboard':'How do I enroll?']
 function stopMic(){const r=rec.current;rec.current=null;r?.controller?.abort();r?.session?.cancel();hear(false);transcribe(false)}
 function quiet(){
  interruptWatch.current?.stop();interruptWatch.current=null;setBargeIn(false);clearTimeout(playbackTimer.current)
  const u=utterance.current;utterance.current=null
  u?.cancel()
  setVoicePreparing(false);play(false);setReadingStatus('')
 }
 function reset(){disarmWake();endLoop();clearConfirmation();stopMic();quiet();pending.current?.abort();pending.current=null;setPartial('');wait(false);notify('')}
 function close(){rememberWake(null);reset();setStudioContext(null);show(false);requestAnimationFrame(()=>trigger.current?.focus())}
  useLayoutEffect(()=>{
  mounted.current=true
  return ()=>{
   mounted.current=false
   const listener=wake.current;wake.current=null;listener?.stop()
   loop.current=false;interruptWatch.current?.stop();interruptWatch.current=null;clearTimeout(playbackTimer.current)
   capturePool.current?.close();capturePool.current=null;clearTimeout(restartTimer.current)
   pending.current?.abort();pending.current=null
   const r=rec.current;rec.current=null;r?.controller?.abort();r?.session?.cancel()
   const audio=utterance.current;utterance.current=null;audio?.cancel();closeLiveAudio()
  }
 },[])
 useEffect(()=>{
   let active=true
   check(true)
   api('/aira').then(({provider:name,actionRevision,liveVoice:supportedLive})=>{
     if(!active)return
     if(actionRevision&&actionRevision!=='tara-agent-5')notify('Reload AccessLearn after installing the TARA update.')
     if(name!==provider)history.current=[]
     configure(name)
     setLiveAvailable(name==='Gemini'&&supportedLive===true)
     let allowed=false
     try{if(name&&user){const key='tara:'+user.id+':'+name,old=sessionStorage.getItem('aira:'+user.id+':'+name);const saved=sessionStorage.getItem(key)??old;allowed=saved==='yes';if(saved)sessionStorage.setItem(key,saved)}}catch{}
     enable(allowed)
   }).catch(()=>{if(active){configure(null);enable(false);notify('Cannot reach AccessLearn. Restart the demo and reopen TARA.')}})
   .finally(()=>{if(active)check(false)})
   return ()=>{active=false}
 },[user?.id])
 useEffect(()=>{if(open)input.current?.focus()},[open])
 useEffect(()=>{if(open)warmSpeech()},[open])
 useEffect(()=>{configureSpeech(cloud&&provider==='Gemini');return ()=>configureSpeech(false)},[cloud,provider])
 // Probe support ahead of recording; never make the microphone click wait on it.
 useEffect(()=>{
  if(!open)return
  let active=true
  nativeFallback.current=null
  local.current={lang:nativeLang,status:'unavailable'};setLocalStatus('unavailable')
  if(!autoCloud)localVoiceAvailability(nativeLang).then(status=>{if(active){local.current={lang:nativeLang,status};setLocalStatus(status)}})
  return ()=>{active=false}
 },[open,nativeLang,autoCloud])
 async function prepareFastVoice(){
  const selected=nativeLang
  setLocalStatus('downloading')
  const ok=await prepareLocalVoice(selected)
  if(local.current.lang!==selected)return
  const status=ok?'available':'unavailable'
  local.current={lang:selected,status};setLocalStatus(status)
  notify(ok?'Fast on-device voice is ready.':'Fast voice is unavailable. Gemini voice remains available.')
 }
 useEffect(()=>{if(feed.current){const f=feed.current;const last=f.querySelector('article:last-of-type');f.scrollTop=last&&!busy?Math.min(f.scrollHeight-f.clientHeight,f.scrollTop+last.getBoundingClientRect().top-f.getBoundingClientRect().top-12):f.scrollHeight}},[messages,busy,open,partial])
 useEffect(()=>{
  function key(e){if(open&&e.key==='Escape'){e.preventDefault();close()}
    if(e.altKey&&e.key.toLowerCase()==='m'){e.preventDefault();if(!open)show(true);else microphone()}}
  function hidden(){if(document.hidden){reset()}}
  window.addEventListener('keydown',key);document.addEventListener('visibilitychange',hidden)
  return()=>{window.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',hidden)}
 })
 function speak(text,replyLanguage=detectLanguage(text),onDone){
  if(!mounted.current)return
  quiet();stopMic();notify('')
  const spoken=spokenIdentity(text,replyLanguage),locale=speechLocale(replyLanguage),rate=store.getState().accessibility.voiceRate||1
  spokenRef.current=spoken
  disarmWake();setVoicePreparing(true)
  const finish=(error)=>{if(utterance.current!==job)return;quiet();if(error){notify(error);set(ms=>[...ms.slice(-29),{answer:error}])}if(onDone&&(!error||onDone!==readNext&&text.startsWith('Hello!')))onDone();else nextTurn()}
  const job=narrate(text,{language:replyLanguage,rate,done:()=>finish(),failed:finish,cancelled:()=>{quiet();nextTurn()},started:()=>{
   if(utterance.current!==job)return
   setVoicePreparing(false);play(true);notify('')
   if(loop.current&&!mutedRef.current&&capturePool.current){setBargeIn(true);interruptWatch.current=watchForInterruption(capturePool.current,{onInterrupt:()=>{if(utterance.current===job)interrupt()},onUnavailable:()=>setBargeIn(false)})}
  }})
  utterance.current=job
 }
 function readNext(){const session=reading.current;if(!session||session.path!==pathRef.current||session.index>=session.chunks.length){setReadingStatus('');nextTurn();return}const i=session.index;speak(session.chunks[i],detectLanguage(session.chunks[i]),()=>{if(reading.current===session){session.index++;readNext()}});setReadingStatus('Reading section '+(i+1)+' of '+session.chunks.length)}
 function beginReading(content,message){reading.current={...content,chunks:readingChunks(content.text),index:0};speak(message,detectLanguage(message),readNext)}
 async function microphone({interrupted=''}={}){
  if(liveVoice)warmLiveAudio()
  disarmWake()
  if(rec.current){
   if(rec.current.session&&rec.current.phase==="listening")rec.current.session.finish()
   else {endLoop();stopMic();notify('Voice input cancelled.')}
   return
  }
  if(!mounted.current||busy||checking||mutedRef.current)return
  quiet();notify('')
  const policy=microphonePolicy()
  if(policy){endLoop();return notify(policy)}
  const token={session:null,phase:"listening",controller:new AbortController()}
  rec.current=token;hear(true)
  const before=loop.current?'':draft
  const active=()=>rec.current===token
  const status=text=>{if(active())notify(text)}
 const readyLocal=!autoCloud&&local.current.lang===nativeLang&&local.current.status==="available"
  const useRecording=cloud&&provider==='Gemini'&&window.MediaRecorder&&navigator.mediaDevices?.getUserMedia&&(autoCloud||nativeFallback.current===nativeLang||(!readyLocal&&!(window.SpeechRecognition||window.webkitSpeechRecognition)))
  const fail=(text,code)=>{if(active()){
   if(loop.current&&code==='no-speech'){stopMic();type('');notify('Still listening. Speak when ready.');nextTurn(500);return}
   if(!useRecording&&cloud&&provider==='Gemini'&&['service-not-allowed','language-not-supported','network'].includes(code)){
    nativeFallback.current=nativeLang;local.current={lang:nativeLang,status:'unavailable'};setLocalStatus('unavailable');stopMic();type(before)
    notify('Browser speech is unavailable. Gemini recording is ready; please repeat your message.')
    if(loop.current)nextTurn(0);return
   }
   endLoop();stopMic();type(before);notify(text);input.current?.focus()
  }}
  function complete(text){
   if(!active())return
   stopMic()
   const words=text.trim().slice(0,600)
   if(!words){if(loop.current){type('');notify('Still listening. Speak when ready.');nextTurn(500)}else{type(before);notify(voiceError('no-speech'))}return}
   if(interrupted&&isSpeechEcho(words,interrupted)){type('');notify('Speaker echo ignored. Try speaking again.');nextTurn();return}
   lastLanguage.current=detectLanguage(words,lastLanguage.current)
   const action=planActions(words,user?.role,{voice:true})
   if(action||confirmRef.current||loop.current||/start listening/i.test(words)){ask(words,{voice:true,preparedPlan:action});return}
   type([before.trim(),words].filter(Boolean).join(' ').slice(0,600))
   notify('Speech recognized. Review your question, then Send.')
   input.current?.focus()
  }
  notify('Requesting microphone access…')
  try{
   if(useRecording){
    if(loop.current&&!capturePool.current)capturePool.current=createVoiceCapturePool()
    token.session=await recordVoice({pool:loop.current?capturePool.current:null,isActive:active,signal:token.controller.signal,silenceMs:pauseMs,onStatus:status,onError:fail,onAudio:async blob=>{
      if(!active()||token.phase!=='listening')return
      token.phase='processing';hear(false);transcribe(true);notify('Converting speech to text with Gemini…')
      try{
       const payload=await audioPayload(blob)
       if(!active())return
       const r=await api('/aira/voice',{method:'POST',body:payload,signal:token.controller.signal})
       complete(r.transcript||'')
      }catch(e){if(active())fail(e.message||'Transcription failed. Try again.')}
    }})
   }else{
    token.session=nativeVoice({lang:nativeLang,local:readyLocal,onStatus:status,onError:fail,onText:text=>{if(active())type([before.trim(),text].filter(Boolean).join(' ').slice(0,600))},onDone:complete})
   }
   if(!active())token.session?.cancel()
  }catch(e){fail(e.name==='Error'?e.message:voiceError(e.name))}
 }
 micLatest.current=microphone
 useEffect(()=>{if(!['/studio','/studio/'].includes(pathname))setStudioContext(null)},[pathname])
 useEffect(()=>{const attach=e=>{if(!['/studio','/studio/'].includes(pathRef.current))return;const d=e.detail;if(!d||!['c','cpp','java','python'].includes(d.language)||typeof d.source!=='string'||typeof d.filename!=='string'||typeof d.diagnostic!=='string')return;reset();setStudioContext({language:d.language,filename:d.filename.slice(0,80),source:d.source.slice(0,12000),diagnostic:d.diagnostic.slice(0,4000)});show(true);type('Please explain my code and any errors in a beginner-friendly way.');requestAnimationFrame(()=>input.current?.focus())};window.addEventListener('accesslearn:studio-question',attach);return()=>window.removeEventListener('accesslearn:studio-question',attach)},[])
 async function ask(raw,{voice=false,preparedPlan}={}){
  const question=raw.trim()==='Find lesson text'?'Show this lesson':raw.trim()
    if(!mounted.current||!question||pending.current||rec.current)return
  if(containsCredential(question)){
   type('');notify(credentialWarning);endLoop();return
  }
  if(cloud&&studioContext&&containsCredential(studioContext.filename,studioContext.source,studioContext.diagnostic)){
   notify(credentialWarning);endLoop();return
  }
  disarmWake();quiet();notify('');type('')
  const previousStep=lastVerifiedStep.current;lastVerifiedStep.current=null
  const userLanguage=detectLanguage(question,lastLanguage.current);lastLanguage.current=userLanguage
  const remember=(answer)=>{history.current=rememberExchange(history.current,question,answer)}
  const q=question.toLowerCase().replace(/[?.!]/g,'').replace(/^(please |go to |show |open |take me to )/,'').trim()
  const add=m=>set(ms=>[...ms.slice(-29),m])
  add({mine:true,answer:question,language:userLanguage})
  const reply=m=>{if(!mounted.current)return;const language=m.language||detectLanguage(m.answer);add({...m,language});if(automatic||loop.current||voice)speak(m.answer,language);else nextTurn()}
  if(/^(?:(?:tara|తారా|aira)[, ]+)?(?:stop|end|exit) (?:voice )?conversation[.!]?$/i.test(question)){
   rememberWake(null);endLoop();clearConfirmation();return reply({answer:'Voice conversation stopped.'})
  }
  const stop=canonicalLocalCommand(question.replace(/^(?:hey )?(?:tara|aira|తారా)[, ]+/i,'').trim().toLowerCase())
  if(/^start listening[.!]?$/i.test(stop)){loop.current=true;setContinuous(true);nextTurn(0);return}
  if(/^(?:stop listening|stop speaking|stop reading|stop|cancel reading)[.!]?$/i.test(stop)){
   if(/stop listening/i.test(stop)){rememberWake(null);endLoop();clearConfirmation();const message='Microphone and wake-word listening stopped.';add({answer:message,mode:'Application control'});if(voice||automatic)speak(message);return}
   clearConfirmation();add({answer:'Stopped. Say continue reading to resume.',mode:'Application control'});nextTurn();return
  }
  if(/^(?:continue|resume) reading[.!]?$/i.test(stop)&&reading.current?.path===pathRef.current&&reading.current.index<reading.current.chunks.length){add({answer:'Resuming reading.',mode:'Application control'});readNext();return}
  let plan
  if(confirmRef.current){
   const decision=question.toLowerCase().replace(/[.!?]/g,'').trim().replace(/^(?:hey )?(?:tara|తారా|aira)[, ]+/,'')
   if(/^(?:cancel|no|no thanks|don't do it|do not confirm)$/.test(decision)){
    clearConfirmation();return reply({answer:'Cancelled. Nothing was changed.'})
   }
   if(!/^(?:yes|confirm|yes confirm|confirm it|proceed|yes proceed)$/.test(decision))return reply({answer:'Please say confirm or cancel, or use the confirmation buttons.'})
   const saved=confirmRef.current;clearConfirmation()
   if(pathRef.current!==saved.path)return reply({answer:'The active page changed. Please repeat the original command.'})
   plan=saved.plan
  }else{
   plan=runtime.current.preparePlan(preparedPlan??planActions(question.replace(/^(?:stop[.!;, ]+)(?=\w)/i,''),user?.role,{voice:voice||!cloud})??contextualPreference(question,previousStep))
   if((!plan||plan.error||plan.actions?.length===1&&plan.actions[0].type==='openVisible'&&!runtime.current.canResolve(plan.actions[0]))&&cloud&&provider&&likelyAppIntent(question)&&!plan?.login&&!plan?.error?.includes('Administrator')&&!plan?.error?.includes('requires its dedicated form')){
    // Try exact contextual links locally first; only ambiguous phrasing uses AI.
    const exact=plan?.actions?.length===1&&plan.actions[0].type==='openVisible'
    let resolved=false
    const initialPath=pathRef.current,choices=intentChoices(user?.role),controller=new AbortController()
    pending.current=controller;wait(true);notify('Interpreting the request using approved actions.')
    try{
     const result=await api('/aira/plan',{method:'POST',body:{question,choices:choices.map(c=>c.label)},signal:controller.signal})
     if(controller.signal.aborted)return
     if(pathRef.current!==initialPath)return reply({answer:'The page changed while I was interpreting your request. Please repeat it.'})
     const ids=result.choices
     if(Array.isArray(ids)&&ids.length&&ids.length<=5&&ids.every(i=>Number.isInteger(i)&&choices[i])){
      const selected=ids.map(i=>choices[i]),actions=selected.flatMap(c=>c.plan.actions)
      if(actions.length<=5&&!actions.slice(0,-1).some(a=>a.type==='readPage')){
       plan={actions,confirm:true,summary:selected.map(c=>c.label).join(', then ')};resolved=true
      }
     }
    }catch(e){if(!controller.signal.aborted)notify('AI action suggestions unavailable. Try a shorter command.')}
    finally{if(pending.current===controller){pending.current=null;wait(false)}}
    if(controller.signal.aborted)return
    if(!resolved&&(exact||!plan))return reply({answer:'No unique approved action matches. Say describe this page to hear available actions.',mode:'Action not completed'})
   }
   if(plan?.confirm){
    const summary=plan.actions?.find(a=>a.type==='submitForm')?.value;const saved={plan,question:summary?'Save profile with full name '+summary:plan.summary||question,path:pathRef.current}
    confirmRef.current=saved;setConfirmation(saved)
    return reply({answer:'Please confirm: '+saved.question+'. Say confirm or cancel, or use the buttons below.',mode:'Confirmation required'})
   }
  }
  if(plan){
   if(plan.error)return reply({mode:'Action not completed',answer:plan.error,sources:plan.login?[{path:'/login',title:'Sign in'}]:[]})
   const controller=new AbortController();pending.current=controller;wait(true)
   try{
    const result=await runtime.current.execute(plan,{confirmed:true,signal:controller.signal,onProgress:notify})
    if(!controller.signal.aborted){
     setUndoAvailable(runtime.current.canUndo())
     if(result.ok&&plan.actions.length===1&&plan.actions[0].type==='step')lastVerifiedStep.current=plan.actions[0]
     if(result.ok&&plan.actions.every(a=>['route','preference','step','toggle','undo','screenSupport'].includes(a.type)))remember(result.message)
     const message=result.ok?localizedControlReply(result.message,userLanguage):result.message
     if(result.ok&&result.reading){add({answer:message,mode:'Application control',language:userLanguage});beginReading(result.reading,message)}else reply({answer:message,mode:result.ok?'Application control':'Action not completed'})
    }
   }finally{
    if(pending.current===controller){pending.current=null;wait(false);if(!utterance.current)nextTurn()}
   }
   return
  }
  if(!cloud&&/^(?:(?:hi|hello|hey)(?:[, ]+tara)?(?:[, ]+how are you)?|help|what can you do|how are you)$/.test(q))return reply({answer:'Hello, I am TARA. Enable Gemini AI to have a full conversation, or ask me to open courses and adjust accessibility settings.'})
  if(!cloud&&/^(how do i enroll|how to enroll)$/.test(q))return reply({answer:'Sign in with a student account, choose Courses, open a course and select Enroll in this course.',sources:[{path:'/courses',title:'Browse courses'}]})
  const controller=new AbortController();pending.current=controller;wait(true)
  let livePlayer
  try{
   if(lesson&&q==='read lesson'){
    const r=await api('/lessons/'+lesson,{signal:controller.signal})
    if(!controller.signal.aborted){const text=r.lesson.content;add({answer:text,mode:r.lesson.title});speak(text)}
   }else{
    const ai=!!provider&&cloud
    if(studioContext&&!ai)return reply({answer:'Enable AI answers above to share the attached code and get a code explanation. Your code has not been sent.',mode:'Coding assistant'})
    const wantLive=ai&&liveAvailable&&liveVoice&&(voice||automatic||loop.current)&&warmLiveAudio()
    let streamedWords=''
    const onAudio=audio=>{
     if(pending.current!==controller||controller.signal.aborted)return
     if(!livePlayer){
      quiet();stopMic();spokenRef.current=streamedWords
      const job=narrateLive({rate:store.getState().accessibility.voiceRate||1,started:()=>{
       if(utterance.current!==job)return;play(true);setVoicePreparing(false);notify('Gemini Live is speaking.')
       if(loop.current&&!mutedRef.current&&capturePool.current){setBargeIn(true);interruptWatch.current=watchForInterruption(capturePool.current,{onInterrupt:()=>{if(utterance.current===job)interrupt()},onUnavailable:()=>setBargeIn(false)})}
      },done:()=>{if(utterance.current===job){quiet();nextTurn()}},failed:message=>{if(utterance.current===job){controller.abort();if(pending.current===controller)pending.current=null;wait(false);setPartial('');quiet();notify(message);nextTurn()}}})
      livePlayer=job;utterance.current=job;setVoicePreparing(true)
     }
     livePlayer.push(audio)
    }
    const r=await api('/aira',{method:'POST',body:{question,lesson,cloud:ai,...(voice||automatic||loop.current?{conversation:true}:{}),...(wantLive?{liveVoice:true}:{}),history:history.current,...(ai&&studioContext?{studio:studioContext}:{})},signal:controller.signal,...(ai?{onDelta:text=>{if(pending.current===controller&&!controller.signal.aborted){streamedWords=(streamedWords+text).slice(0,4500);setPartial(streamedWords);if(livePlayer)spokenRef.current=streamedWords}},...(wantLive?{onAudio}:{})}:{})})
    if(!controller.signal.aborted){
      setPartial('')
                  if(r.generated||r.mode==='Local study tutor'||r.mode?.startsWith('Study notes'))remember(r.answer)
      else if(r.mode==='Local tutor limits')history.current=[]
      // Source is intentionally attached to one successful AI turn only.
      if(r.generated&&studioContext)setStudioContext(null)
      if(r.liveAudio&&livePlayer){add({...r,retry:null});livePlayer.finish()}
      else reply({...r,retry:r.retry?question:null})
    }
   }
  }catch(e){if(!controller.signal.aborted){quiet();endLoop();notify(e.message);type(question)}}
  finally{if(pending.current===controller){pending.current=null;setPartial('');wait(false);input.current?.focus();if(!utterance.current)nextTurn()}}
 }
 askLatest.current=ask
 if(!open)return <><span className="sr-only" role="status">{wakeState?wakeNotice:""}</span><button type="button" aria-label="Ask TARA AI assistant" aria-keyshortcuts="Alt+M" className="aira-fab" ref={trigger} onClick={()=>show(true)}><AudioLines/> {wakeState?wakeNotice:"Ask TARA"}</button></>
 return <section className={'aira'+(continuous?' aira-conversation':'')+(continuous&&muted?' aira-conversation-muted':'')} aria-label="TARA AI assistant">
 <header><div className={listening?"aira-orb aira-orb-listening":"aira-orb"}><AudioLines/></div><div><strong>TARA</strong><small className="tara-identity">{TARA_EXPANSION}</small></div>
 <button aria-label="Clear conversation" onClick={()=>{reset();history.current=[];lastVerifiedStep.current=null;lastLanguage.current='en';set([]);setStudioContext(null);type('')}}><Trash2/></button>
 <button aria-label="Close assistant" onClick={close}><X/></button></header>
 <div className="aira-mode" data-action-revision="tara-agent-5">
 {checking?'Checking AI availability…':provider?<><button type="button" aria-pressed={cloud} disabled={busy||listening||transcribing||continuous||voicePreparing} onClick={()=>chooseAI(!cloud)}><Sparkles/>{cloud?provider+' AI on':'Use '+provider+' AI'}</button>
 <small>{cloud?'Tap to turn off. Clear chat to forget context.':'Enable AI conversation and multilingual voice. Share questions, up to '+MAX_EXCHANGES+' recent exchanges, relevant course excerpts, approved action labels and speech requests with '+provider+'.'}</small></>:user?<small>Local study tutor - full AI is not configured. Programming questions and follow-ups work locally. Configure AI in the local .env file and restart for full AI conversation.</small>:<Link to="/login" onClick={close}>Sign in for AI answers</Link>}
 </div>
 {continuous&&<AiraVoicePanel state={speaking?'speaking':busy||transcribing||voicePreparing?'thinking':muted?'muted':listening?'listening':'ready'} muted={muted} speaking={speaking} interrupted={bargeIn} listening={listening} draft={draft} notice={notice} onMute={toggleMute} onCancel={cancelTask} onInterrupt={interrupt} onFinish={()=>rec.current?.session?.finish()} onEnd={toggleConversation} />}
 <div ref={feed} className="aira-feed" role="log" aria-live={automatic||continuous?'off':'polite'} tabIndex={0} aria-label="Conversation">
 {!messages.length&&!continuous&&<div className="aira-welcome"><div className="aira-art" aria-hidden="true"><span/><span/><GraduationCap/><Sparkles/></div><h2>Hi, I'm TARA!</h2><p>{provider?'Ask a question or control AccessLearn with your voice.':lesson?'Ask about a programming concept in this lesson.':'Ask a programming question or use voice to control AccessLearn. Full conversational AI requires local setup.'}</p></div>}
 {!messages.length&&!continuous&&<div className="aira-start">{shortcuts.map((t,i)=>{
 const Icon=[Compass,Sparkles,BookOpen][i]
 return <button key={t} disabled={checking||listening||transcribing} onClick={()=>ask(t)}><Icon/>{t}<ArrowRight/></button>
 })}</div>}
 {messages.map((m,i)=><article key={i} className={m.mine?'aira-mine':''}><small>{m.mine?'You':m.mode==='Gemini'||m.mode==='OpenAI'?'TARA':m.mode||'TARA'}</small><p lang={m.language==='te'?'te':m.language==='mixed'?'te-Latn':'en'}>{m.answer}</p>
 {m.liveAudio&&Number.isFinite(m.latency?.firstAudioMs)&&<small>First Live audio: {(m.latency.firstAudioMs/1000).toFixed(2)} s (server)</small>}
 {m.liveFallback&&<small>Live voice unavailable; normal Gemini response used.</small>}
 {m.sources?.map(s=><Link to={s.path} key={s.path} onClick={close}><BookOpen/>{s.title}<ArrowUpRight/></Link>)}
 {!m.mine&&<button aria-label="Read reply aloud" disabled={busy||voicePreparing} onClick={()=>speak(m.answer,m.language)}><Volume2/> Listen</button>}
 {m.retry&&<button disabled={busy||checking||listening||transcribing} onClick={()=>ask(m.retry)}>Retry</button>}</article>)}
 {(messages.at(-1)?.generated||messages.at(-1)?.mode==='Local study tutor')&&!busy&&<div className="aira-suggest">{['Give an example','Explain more simply'].map(t=><button key={t} disabled={listening||checking||transcribing} onClick={()=>ask(t)}>{t}</button>)}</div>}
 {partial&&<article aria-live="off" aria-label="Response arriving"><small>TARA</small><p>{partial}</p></article>}
 {busy&&<p role="status">{partial?'TARA is responding.':'TARA is thinking.'}</p>}</div>
 <div className="aira-tools">
 {confirmation&&<div className="aira-confirm" role="group" aria-label="Confirm requested action"><strong>Confirm requested action</strong><p>{confirmation.question}</p><button type="button" disabled={busy} onClick={()=>{stopMic();ask('confirm')}}>Confirm</button><button type="button" disabled={busy} onClick={()=>{stopMic();ask('cancel')}}>Cancel</button></div>}
 {readingStatus&&<div role="status" className="aira-status">{readingStatus} <button type="button" onClick={()=>{quiet();nextTurn()}}>Stop reading</button></div>}
 <div className="aira-voice-controls">{!continuous&&<button type="button" aria-pressed={wakeState} disabled={busy||listening||transcribing||speaking||checking} onClick={toggleWake}>{wakeState?'Stop wake-word listening':'Enable Hey TARA'}</button>}{!continuous&&!wakeState&&<button type="button" disabled={checking||busy||listening||transcribing||speaking} onClick={()=>arm("browser",true)}>Enable browser wake (audio may go online)</button>}{!continuous&&<button type="button" aria-pressed={continuous} disabled={!continuous&&(checking||busy||transcribing||voicePreparing)} onClick={toggleConversation}><AudioLines/> Start voice conversation</button>}{undoAvailable&&<button type="button" disabled={busy||listening||transcribing||!!confirmation} onClick={()=>ask('Undo last change')}>Undo accessibility change</button>}</div>
 
 {!continuous&& <div role="status" className="aira-status">{notice||(listening?'Listening… Review the words before sending.':speaking?'Reading aloud…':'')}</div>}
 {studioContext&&<div className="aira-code-attachment" role="group" aria-label="Attached code"><strong>Attached: {studioContext.filename}</strong><small>When you send with AI answers enabled, up to 12,000 characters of this file and 4,000 characters of diagnostics will be shared with the AI provider. Remove passwords and API keys first. This attachment is cleared after a successful AI reply. TARA will not edit your program.</small><button type="button" onClick={()=>setStudioContext(null)}>Remove code attachment</button></div>}
 <form onSubmit={e=>{e.preventDefault();ask(draft)}}>
 <button type="button" className={listening?'aira-hot':transcribing?'aira-processing':''} aria-label={transcribing?'Cancel transcription':listening?'Stop microphone':'Dictate question'} onClick={()=>{if(busy){cancelTask();setTimeout(()=>micLatest.current?.(),0)}else microphone()}} disabled={voicePreparing||checking||continuous}>{listening||transcribing?<Square/>:<Mic/>}</button>
 <input aria-label="Message TARA" placeholder="Ask TARA…" ref={input} maxLength={600} value={draft} onChange={e=>type(e.target.value)} readOnly={listening||transcribing||busy}/>
 {(speaking||busy||voicePreparing)?<button type="button" aria-label="Stop" onClick={busy?cancelTask:continuous?interrupt:reset} disabled={continuous&&!busy&&(!speaking||muted)}><Square/></button>:<button type="submit" aria-label="Send question" disabled={!draft.trim()||listening||transcribing}><Send/></button>}</form>
 <div className="aira-options"><select aria-label="Dictation language" disabled={continuous||listening||transcribing} value={lang} onChange={e=>language(e.target.value)}><option value="auto">Auto · English / Telugu / Teluglish</option><option value="en-IN">English (browser)</option><option value="te-IN">తెలుగు (browser)</option></select>
 <label><input type="checkbox" checked={automatic} onChange={e=>{auto(e.target.checked);if(!e.target.checked&&!loop.current)quiet()}}/> Read replies</label></div>

 <div className="aira-voice-options">
 {cloud&&liveAvailable&&<label><input type="checkbox" checked={liveVoice} disabled={busy||listening||transcribing||continuous||speaking} onChange={e=>{const enabled=e.target.checked;if(enabled&&!warmLiveAudio()){notify('Live audio is unavailable in this browser.');return}setLiveVoice(enabled);if(enabled)auto(true);else closeLiveAudio()}}/> Gemini Live voice (uses Live model quota)</label>}
 {localStatus==='downloadable'&&<button type="button" disabled={listening||busy||transcribing} onClick={prepareFastVoice}>Enable fast on-device voice</button>}
 {localStatus==='downloading'&&<small role="status">Preparing fast voice…</small>}
 {autoCloud?<small>Auto language recognition ready</small>:localStatus==='available'?<small>Fast on-device recognition ready</small>:null}{cloud&&provider==='Gemini'&&<label>Listening pause <select aria-label="Listening pause" value={pauseMs} disabled={listening||transcribing} onChange={e=>setPauseMs(Number(e.target.value))}><option value={600}>Fast</option><option value={900}>Balanced</option><option value={1400}>Longer</option></select></label>}
 </div>
 <small>{cloud&&provider?provider+' · Verify answers against sources':'Course search'} · {autoCloud?'English, Telugu and Teluglish recordings are sent to Gemini for automatic transcription.':localStatus==='available'?'Speech is recognized on this device using the selected language.':cloud&&provider==='Gemini'?'Microphone recordings may be sent to Gemini for transcription.':'Browser dictation uses one selected language and may use an online speech service. For on-device recognition, enable fast on-device voice when available.'} Wake listening resumes on visible visits after opt-in. Browser wake may send standby audio to the browser provider. Close TARA to disable. Voice conversation pauses recognition during replies; compatible microphones can detect interruption locally. Keep passwords private.</small>
 </div></section>
}

