import {test} from 'node:test'
import assert from 'node:assert/strict'
import {provider,generate} from '../server/aira.mjs'
for (const name of ['Gemini','OpenAI']) {
 test(name+' uses a server header and sends only the question and selected passages',async()=>{
   const google=name==='Gemini'
   const key=google?'GEMINI_API_KEY':'OPENAI_API_KEY'
   const env={AIRA_PROVIDER:name.toLowerCase()}
   assert.equal(provider(env),null)
   env[key]='test-secret'
   assert.equal(provider(env),name)
   const fake=async(url,{headers,body})=>{
     assert.ok(!url.includes(env[key]) && !body.includes(env[key]) && !body.includes('private-id'))
     assert.ok(headers[google?'x-goog-api-key':'Authorization'].includes(env[key]))
     const data=JSON.parse(body)
     const input=JSON.parse(google?data.contents[0].parts[0].text:data.input)
     assert.deepEqual(input,{query:'Question',passages:[{title:'Topic',body:'Text'}]})
     return Response.json(google?{candidates:[{content:{parts:[{text:'Answer'}]}}]}:{output:[{content:[{type:'output_text',text:'Answer'}]}]})
   }
   assert.equal(await generate(name,'Question',[{title:'Topic',body:'Text',id:'private-id'}],env,fake),'Answer')
 })
}
test('Gemini receives the previous exchange with a follow-up',async()=>{
 const history=[{question:'What is recursion?',answer:'A function calling itself.'}]
 const fake=async(url,{body})=>{
   const input=JSON.parse(JSON.parse(body).contents[0].parts[0].text)
   assert.deepEqual(input.history,history)
   assert.equal(input.query,'Give an example')
   return Response.json({candidates:[{content:{parts:[{text:'Factorial'}]}}]})
 }
 assert.equal(await generate('Gemini','Give an example',[],{GEMINI_API_KEY:'test'},fake,history),'Factorial')
})
test('unsupported model selects an available Flash model from Google only',async()=>{
 const calls=[]
 const fake=async url=>{
  calls.push(url)
  if(calls.length===1)return Response.json({error:{message:'model not found'}},{status:404})
  if(calls.length===2)return Response.json({models:[{name:'models/gemini-3.1-flash-lite',supportedGenerationMethods:['generateContent']}]})
  return Response.json({candidates:[{content:{parts:[{text:'OK'}]}}]})
 }
 assert.equal(await generate('Gemini','What is recursion?',[],{GEMINI_API_KEY:'test'},fake),'OK')
 assert.match(calls[2],/gemini-3.1-flash-lite:generateContent$/)
})
test('invalid key returns safe guidance without retrying or echoing secrets',async()=>{
 let count=0
 const fake=async()=>{count++;return Response.json({error:{message:'API key not valid. test-secret'}},{status:400})}
 await assert.rejects(generate('Gemini','test',[],{GEMINI_API_KEY:'test-secret'},fake),e=>e.hint.includes('invalid')&&!e.hint.includes('secret'))
 assert.equal(count,1)
})

test('voice conversation uses concise spoken responses, retains context and supports cancellation',async()=>{
 const history=[{question:'Can you increase the text size?',answer:'Text size is now 110%.'}]
 const controller=new AbortController()
 const fake=async(url,{body,signal})=>{
  const data=JSON.parse(body)
  assert.match(data.systemInstruction.parts[0].text,/spoken conversation/)
  assert.ok(data.generationConfig.maxOutputTokens<2048)
  assert.deepEqual(JSON.parse(data.contents[0].parts[0].text).history,history)
  controller.abort();assert.equal(signal.aborted,true)
  return Response.json({candidates:[{content:{parts:[{text:'Your text is now 110%.'}]}}]})
 }
 assert.equal(await generate('Gemini','What changed?',[],{GEMINI_API_KEY:'test'},fake,history,null,controller.signal,true),'Your text is now 110%.')
})


test('Gemini key selects Gemini when no provider has been set; explicit off is respected',()=>{
 assert.equal(provider({GEMINI_API_KEY:'fixture-only'}),'Gemini')
 assert.equal(provider({TARA_PROVIDER:'off',GEMINI_API_KEY:'fixture-only'}),null)
 assert.equal(provider({TARA_PROVIDER:'openai',GEMINI_API_KEY:'fixture-only'}),null)
})
test('credential-like prompt or history is blocked before making a provider request',async()=>{
 const source='AIza'+'X'.repeat(35),env={GEMINI_API_KEY:'fixture-only'}
 const forbidden=async()=>{throw new Error('Unexpected external request')}
 await assert.rejects(generate('Gemini','Explain '+source,[],env,forbidden),/Sensitive content blocked/)
 await assert.rejects(generate('Gemini','Explain this code',[{title:'Source',body:source}],env,forbidden),/Sensitive content blocked/)
 const fake=async(url,options)=>{
  assert.equal(options.redirect,'error')
  return Response.json({candidates:[{content:{parts:[{text:'answer'}]}}]})
 }
 assert.equal(await generate('Gemini','Plain question',[],env,fake),'answer')
})