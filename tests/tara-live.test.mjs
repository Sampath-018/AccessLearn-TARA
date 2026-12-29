import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateLiveReply} from '../server/tara-live.mjs'

const pcm=Buffer.alloc(480).toString('base64')
class FakeSocket{
 static instances=[]
 constructor(url){this.url=url;this.sent=[];FakeSocket.instances.push(this);queueMicrotask(()=>this.onopen?.())}
 send(raw){const message=JSON.parse(raw);this.sent.push(message);if(message.setup)queueMicrotask(()=>this.emit({setupComplete:{}}))}
 emit(message){this.onmessage?.({data:JSON.stringify(message)})}
 close(){this.closed=true}
}
const tick=()=>new Promise(r=>setImmediate(r))
test('Gemini Live protocol streams actual PCM and transcript before turn completion; selects Kore',async()=>{
 const text=[],audio=[],env={GEMINI_API_KEY:'fixture-secret'},history=[{question:'What is Redux?',answer:'State management.'}]
 const promise=generateLiveReply({question:'Give an example',history,docs:[],instruction:'You are TARA.',env,Socket:FakeSocket,onText:t=>text.push(t),onAudio:a=>audio.push(a)})
 await tick();const socket=FakeSocket.instances.at(-1),setup=socket.sent[0].setup
 assert.equal(setup.model,'models/gemini-live-1');assert.equal(setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,'Kore')
 assert.deepEqual(setup.generationConfig.responseModalities,['AUDIO']);assert.equal(setup.outputAudioTranscription.constructor,Object)
 assert.ok(!JSON.stringify(socket.sent).includes('fixture-secret'));assert.deepEqual(JSON.parse(socket.sent[1].clientContent.turns[0].parts[0].text).history,history)
 socket.emit({serverContent:{outputTranscription:{text:'Here is '},modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:pcm}}]}}})
 assert.deepEqual(text,['Here is ']);assert.deepEqual(audio,[pcm]);assert.equal(socket.closed,undefined)
 socket.emit({serverContent:{outputTranscription:{text:'an example.'},turnComplete:true,interactionStatus:'IDLE'}})
 const result=await promise;assert.equal(result.answer,'Here is an example.');assert.ok(result.latency.firstAudioMs>=0);assert.equal(socket.closed,true)
})
test('Live responds safely to interrruption and rejects non-PCM output',async()=>{
 const controller=new AbortController()
 const cancelled=generateLiveReply({question:'Hello',instruction:'Tara',env:{GEMINI_API_KEY:'fixture'},Socket:FakeSocket,signal:controller.signal,onAudio:()=>assert.fail('no audio'),onText:()=>{}})
 await tick();const first=FakeSocket.instances.at(-1);controller.abort();await assert.rejects(cancelled);assert.equal(first.closed,true)
 const invalid=generateLiveReply({question:'Hello',instruction:'Tara',env:{GEMINI_API_KEY:'fixture'},Socket:FakeSocket,onAudio:()=>assert.fail('invalid audio'),onText:()=>{}})
 await tick();const second=FakeSocket.instances.at(-1);second.emit({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/mpeg',data:pcm}}]}}})
 await assert.rejects(invalid,/unavailable/);assert.equal(second.closed,true)
})
test('Live rejects incomplete turns and does not disclose remote error text',async()=>{
 const result=generateLiveReply({question:'Hello',instruction:'Tara',env:{GEMINI_API_KEY:'fixture'},Socket:FakeSocket,onAudio:()=>{},onText:()=>{}})
 await tick();const socket=FakeSocket.instances.at(-1);socket.emit({error:{message:'fixture secret'}})
 await assert.rejects(result,e=>e.message==='Gemini Live voice unavailable')
})
