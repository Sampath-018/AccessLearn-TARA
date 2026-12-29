import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generate} from '../server/aira.mjs'
import {MAX_EXCHANGES,CONTEXT_CHARS,rememberExchange,recentContext,needsCourseContext,readFrames,contextualPreference} from '../shared/tara-conversation.mjs'
import {detectLanguage} from '../shared/tara-language.mjs'
import {planActions} from '../src/components/aira-actions.mjs'

const encoder=new TextEncoder()
function streamResponse(events){
 const bytes=encoder.encode(events.map(data=>'data: '+JSON.stringify(data)+'\r\n\r\n').join(''))
 return new Response(new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=7)c.enqueue(bytes.subarray(i,i+7));c.close()}}),{headers:{'Content-Type':'text/event-stream'}})
}
const chunk=(text,finishReason)=>({candidates:[{content:{parts:[{text}]},...(finishReason?{finishReason}:{})}]})
test('streamed Gemini reply delivers actual chunks, preserves Telugu Unicode, suppresses thoughts',async()=>{
 const pieces=[],te='\u0c24\u0c3e\u0c30\u0c3e'
 const env={GEMINI_API_KEY:'private',GEMINI_MODEL:'gemini-3.5-flash-lite'}
 const request=async(url,options)=>{
  assert.match(url,/:streamGenerateContent\?alt=sse$/)
  const data=JSON.parse(options.body)
  assert.equal(data.generationConfig.thinkingConfig.thinkingLevel,'minimal')
  return streamResponse([{candidates:[{content:{parts:[{text:'private reasoning',thought:true}]}}]},chunk(te+' '),chunk('is ready.','STOP')])
 }
 const answer=await generate('Gemini','Hello',[],env,request,[],null,undefined,true,null,text=>pieces.push(text))
 assert.deepEqual(pieces,[te+' ','is ready.']);assert.equal(answer,te+' is ready.')
})
test('incomplete provider stream does not produce a false successful reply',async()=>{
 await assert.rejects(generate('Gemini','Hello',[],{GEMINI_API_KEY:'test'},async()=>streamResponse([chunk('Partial')]),[],null,undefined,true,null,()=>{}),/ended unexpectedly/)
})
test('chat model fallback is remembered independently from transcription model',async()=>{
 const env={GEMINI_API_KEY:'test',GEMINI_MODEL:'retired'},calls=[]
 const request=async url=>{
  calls.push(url)
  if(url.includes('retired'))return Response.json({error:{message:'model not found'}},{status:404})
  if(url.includes('pageSize'))return Response.json({models:[{name:'models/gemini-3.1-flash-lite',supportedGenerationMethods:['generateContent']}]})
  return Response.json(chunk('Hello','STOP'))
 }
 await generate('Gemini','Hello',[],env,request)
 await generate('Gemini','Follow up',[],env,request)
 assert.equal(calls.length,4);assert.match(calls.at(-1),/gemini-3.1-flash-lite/)
})
test('optional reasoning model is used only for complex chat, and malformed requests are not retried',async()=>{
 const env={GEMINI_API_KEY:'test',GEMINI_MODEL:'gemini-3.5-flash-lite',GEMINI_REASONING_MODEL:'chosen-reasoning-model'},urls=[]
 const request=async(url,options)=>{urls.push(url);return Response.json(chunk('OK','STOP'))}
 await generate('Gemini','Hello',[],env,request)
 await generate('Gemini','Debug this algorithm',[],env,request)
 assert.match(urls[0],/gemini-3.5-flash-lite/);assert.match(urls[1],/chosen-reasoning-model/)
 let tries=0
 await assert.rejects(generate('Gemini','Hello',[],env,async()=>{tries++;return Response.json({error:{message:'invalid request'}},{status:400})}))
 assert.equal(tries,1)
})
test('memory keeps more than four recent turns within a bounded context and does not mutate input',()=>{
 let history=[]
 for(let i=0;i<14;i++)history=rememberExchange(history,'Question '+i,'Answer '+i)
 assert.equal(history.length,MAX_EXCHANGES);assert.equal(history[0].question,'Question 2');assert.equal(history.at(-1).question,'Question 13')
 const large=Array(12).fill({question:'a'.repeat(600),answer:'b'.repeat(1800)})
 assert.ok(recentContext(large).reduce((n,m)=>n+m.question.length+m.answer.length,0)<=CONTEXT_CHARS)
 assert.equal(large.length,12)
})
test('course retrieval is intent-sensitive, not mandatory for general conversation or code attachments',()=>{
 assert.equal(needsCourseContext('Hi Tara, how are you?'),false)
 assert.equal(needsCourseContext('What is React?'),false)
 assert.equal(needsCourseContext('Explain my code',{studio:{}}),false)
 assert.equal(needsCourseContext('Tell me about my enrolled courses'),true)
 assert.equal(needsCourseContext('Summarize this lesson',{lesson:'id'}),true)
 assert.equal(needsCourseContext('Tell me more',{history:[{question:'Explain my course content'}]}),true)
})
test('more natural Teluglish command variants route to existing verified actions; follow-ups keep language',()=>{
 assert.equal(detectLanguage('Tara, courses ki vellandi'),'mixed')
 assert.equal(detectLanguage('Give an example','te'),'te')
 assert.equal(detectLanguage('Explain this in English','te'),'en')
 assert.equal(planActions('Tara, courses ki vellandi','student').actions[0].path,'/courses')
 assert.equal(planActions('naa courses chupinchandi','student').actions[0].path,'/student/courses')
 assert.equal(planActions('text chala chinnaga undi','student').actions[0].key,'fontScale')
 assert.equal(planActions('dark mode on pettu','student').actions[0].key,'darkMode')
 assert.equal(planActions('font size penchu vaddu','student'),null)
 assert.equal(planActions('Explain dark mode','student'),null)
})
test('browser stream frame decoder handles a split Telugu character and final result',async()=>{
 const text='\u0c24\u0c3e\u0c30\u0c3e',bytes=encoder.encode(JSON.stringify({type:'delta',text})+'\n'+JSON.stringify({type:'done',data:{answer:text}})+'\n')
 const body=new ReadableStream({start(c){for(const x of bytes)c.enqueue(Uint8Array.of(x));c.close()}}),events=[]
 for await(const frame of readFrames(body))events.push(frame)
 assert.deepEqual(events,[{type:'delta',text},{type:'done',data:{answer:text}}])
})
test('contextual preference follow-up only repeats a verified reversible step',()=>{
 const prev={type:'step',key:'fontScale',delta:1}
 assert.deepEqual(contextualPreference('A little more',prev),{actions:[prev],confirm:false})
 assert.deepEqual(contextualPreference('Decrease it again',prev),{actions:[{...prev,delta:-1}],confirm:false})
 assert.equal(contextualPreference('Again',{type:'signOut'}),null)
 assert.equal(contextualPreference('Again',null),null)
 assert.equal(contextualPreference('Why?',prev),null)
})
