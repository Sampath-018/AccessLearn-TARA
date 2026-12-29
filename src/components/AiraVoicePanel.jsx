import {AudioLines,Mic,MicOff,Square,PhoneOff,Volume2} from 'lucide-react'
const states={listening:'Listening',thinking:'Thinking',speaking:'Speaking',muted:'Microphone muted',ready:'Ready'}
export default function AiraVoicePanel({state,muted,speaking,interrupted,listening,draft,notice,onMute,onCancel,onInterrupt,onFinish,onEnd}){
 return <div className="aira-live-panel" aria-label="Real-time voice conversation" data-voice-state={state}>
  <div className={'aira-live-visual aira-live-'+state} aria-hidden="true"><div className="aira-live-halo"/><div className="aira-live-core"><AudioLines/></div><div className="aira-live-wave">{Array.from({length:9},(_,i)=><span key={i} style={{'--i':i}}/>)}</div></div>
  <div className="aira-live-status" role="status" aria-live="polite"><span className={'aira-live-dot aira-live-dot-'+state}/>{states[state]}</div>
  <p className="aira-live-hint">{muted?'Unmute to continue.':speaking?(interrupted?'Speak to interrupt, or tap Interrupt.':'Tap Interrupt to speak again.'):state==='thinking'?(notice||'Preparing a response.'):notice||'Speak naturally. TARA will reply aloud.'}</p>
  {draft&&state==='listening'&&<p className="aira-live-transcript" aria-label="Live transcription">{draft}</p>}
  <div className="aira-live-actions">
   <button type="button" aria-label={muted?'Unmute microphone':'Mute microphone'} aria-pressed={muted} onClick={onMute}>{muted?<MicOff/>:<Mic/>}{muted?'Unmute':'Mute'}</button>
   {state==='thinking'?<button type="button" onClick={onCancel}><Square/> Cancel task</button>:speaking?<button type="button" disabled={muted} onClick={onInterrupt}><Volume2/> Interrupt</button>:listening?<button type="button" onClick={onFinish}><Square/> Finish speaking</button>:null}
   <button type="button" className="aira-live-end" aria-label="Stop voice conversation" onClick={onEnd}><PhoneOff/> End conversation</button>
  </div>
 </div>
}

