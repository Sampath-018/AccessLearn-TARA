import test from 'node:test'
import assert from 'node:assert/strict'
import {planActions} from '../src/components/aira-actions.mjs'
import {wakePhrase,createWakeListener} from '../src/components/tara-wake.mjs'
test('contextual ordered actions, reading and form commands are bounded',()=>{
 const plan=planActions('Open the second course and read the content','student')
 assert.deepEqual(plan.actions,[{type:'ordinal',index:2,kind:'course',read:false},{type:'readPage'}])
 assert.equal(planActions('Read first lesson','student').actions[0].read,true)
 assert.equal(planActions('Submit the form','student').confirm,true)
 assert.equal(planActions('Fill full name with Tara Student','student').actions[0].value,'Tara Student')
 assert.ok(planActions('Read this page and go back','student').error)
 assert.deepEqual(planActions('Stop. Go back and increase font size','student').actions.map(a=>a.type),['back','step'])
 assert.equal(planActions('ఈ పేజీ మొత్తం చదువు','student').actions[0].type,'readPage')
})
test('wake word accepts genuine prefix, not incidental references',()=>{
 assert.deepEqual(wakePhrase('Hey Tara, open courses'),{command:'open courses'})
 assert.deepEqual(wakePhrase('హే తారా'),{command:''})
 assert.equal(wakePhrase('I heard someone say hey Tara'),null)
 assert.equal(wakePhrase('hey tarantula'),null)
})
test('unsupported local wake word fails without starting cloud recognition',async()=>{
 let starts=0,issue=''
 class SR{static async available(){return 'unavailable'} start(){starts++}}
 Object.defineProperty(SR.prototype,'processLocally',{value:false,writable:true})
 const wake=createWakeListener({window:{SpeechRecognition:SR,isSecureContext:true,document:{}},onStatus(){},onWake(){throw Error('Unexpected wake')},onError:m=>issue=m})
 await wake.arm();assert.equal(starts,0);assert.match(issue,/on-device/)
})

import {resolveIntent} from '../server/aira.mjs'
test('AI intent selector only accepts in-range integer indices, never executable model output',async()=>{
 const env={TARA_PROVIDER:'gemini',GEMINI_API_KEY:'test'}
 const payload={question:'Could you make this page easier to see?',choices:['Open Courses','Enable high contrast']}
 const fake=answer=>async(url,{body})=>{
  const req=JSON.parse(body),data=JSON.parse(req.contents[0].parts[0].text)
  assert.deepEqual(data.choices,[{index:0,label:'Open Courses'},{index:1,label:'Enable high contrast'}])
  assert.match(req.systemInstruction.parts[0].text,/zero-based/)
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(answer)}]}}]})
 }
 assert.deepEqual(await resolveIntent(payload,env,fake({choices:[1,1]})),[1])
 assert.deepEqual(await resolveIntent(payload,env,fake({choices:[400]})),[])
 assert.deepEqual(await resolveIntent(payload,env,fake({choices:[1],javascript:'forbidden'})),[])
 assert.deepEqual(await resolveIntent(payload,env,fake({choices:['1']})),[])
})

import {selectSpeechVoice} from '../src/components/aira-voice.mjs'
test('fallback never chooses an unknown or male voice',()=>{const voices=[{name:'Microsoft David',lang:'en-US',default:true},{name:'Unknown Natural',lang:'te-IN'}];assert.equal(selectSpeechVoice(voices,'en-IN'),undefined);assert.equal(selectSpeechVoice(voices,'te-IN'),undefined)})
