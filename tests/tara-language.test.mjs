import {test} from 'node:test'
import assert from 'node:assert/strict'
import {detectLanguage,spokenIdentity,speechLocale,canonicalLocalCommand,localizedControlReply,TARA_EXPANSION} from '../shared/tara-language.mjs'
import {planActions} from '../src/components/aira-actions.mjs'
import {generate,synthesizeSpeech,transcribeAudio} from '../server/aira.mjs'
test('TARA is pronounced as a word and detects English Telugu and Romanized Teluglish',()=>{
 assert.equal(TARA_EXPANSION,'Thoughtful AI for Responsive Assistance')
 assert.equal(detectLanguage('Hi TARA, how are you?'),'en')
 assert.equal(detectLanguage('నాకు Java అర్థం కావడం లేదు.'),'te')
 assert.equal(detectLanguage('TARA, naaku Redux simple ga explain cheyyi.'),'mixed')
 assert.equal(spokenIdentity('Hello, I am TARA.','en'),'Hello, I am Tara.')
 assert.equal(spokenIdentity('I am T-A-R-A','en'),'I am Tara')
 assert.equal(spokenIdentity('నేను TARA.','te'),'నేను తారా.')
 assert.equal(speechLocale('te'),'te-IN')
 assert.equal(speechLocale('en'),'en-IN')
})
test('multilingual commands use the verified existing local action controller without interpreting questions as commands',()=>{
 assert.equal(planActions('TARA, Open Courses.','student').actions[0].path,'/courses')
 assert.equal(planActions('తారా, accessibility settings open cheyyi.','student').actions[0].path,'/student/accessibility')
 assert.equal(planActions('TARA, font size పెంచు.','student').actions[0].key,'fontScale')
 assert.equal(planActions('TARA, high contrast on cheyyi.','student').actions[0].key,'highContrast')
 assert.equal(planActions('నాకు Java అర్థం కావడం లేదు.','student'),null)
 assert.equal(planActions('TARA, naaku Redux simple ga explain cheyyi.','student'),null)
 assert.equal(planActions('Tell me something interesting.','student'),null)
 assert.equal(canonicalLocalCommand('font size penchu vaddu'),'font size penchu vaddu')
 assert.match(localizedControlReply('Text size is now 110%.','te'),/110%/)
})
test('Gemini prompt preserves multilingual, general conversation, academic and context support',async()=>{
 const messages=['Hi TARA, how are you?','Tell me something interesting.','Explain React in simple English.','నాకు Java అర్థం కావడం లేదు.','TARA, naaku Redux simple ga explain cheyyi.']
 const history=[{question:'Hello',answer:'Hi, I am TARA'}]
 for(const question of messages){
  const fake=async(url,{body})=>{
   const request=JSON.parse(body)
   const prompt=request.systemInstruction.parts[0].text
   for(const phrase of ['TARA (Thoughtful AI for Responsive Assistance)','everyday life','Teluglish','recent exchanges','AccessLearn course claims'])assert.ok(prompt.includes(phrase),phrase)
   assert.equal(JSON.parse(request.contents[0].parts[0].text).query,question)
   assert.deepEqual(JSON.parse(request.contents[0].parts[0].text).history,history)
   return Response.json({candidates:[{content:{parts:[{text:'Provider response'}]}}]})
  }
  assert.equal(await generate('Gemini',question,[],{GEMINI_API_KEY:'test'},fake,history),'Provider response')
 }
})
test('recorded speech requests auto-detect Telugu and code-switching and preserve transcript',async()=>{
 const transcript='తారా, నాకు React explain చెయ్యి'
 const fake=async(url,{body})=>{
  const request=JSON.parse(body)
  assert.match(request.systemInstruction.parts[0].text,/Telugu-English code switching/)
  assert.equal(request.generationConfig.responseMimeType,'application/json')
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({transcript})}]}}]})
 }
 assert.equal(await transcribeAudio({mime:'audio/webm',audio:Buffer.alloc(400).toString('base64')},{GEMINI_API_KEY:'test'},fake),transcript)
})
test('Gemini Telugu speech fallback receives spoken identity, uses private key header and returns only validated WAV',async()=>{
 const wav=Buffer.alloc(100);wav.write('RIFF',0);wav.write('WAVE',8)
 const fake=async(url,{body,headers})=>{
  assert.ok(url.endsWith('/interactions'))
  assert.equal(headers['x-goog-api-key'],'secret')
  assert.ok(!body.includes('secret'))
  const request=JSON.parse(body)
  assert.equal(request.store,false)
  assert.equal(request.input[0].content[0].text,'నేను తారా.')
  assert.equal(request.response_format.type,'audio')
  return Response.json({steps:[{type:'model_output',content:[{type:'audio',data:wav.toString('base64')}]}]})
 }
 assert.deepEqual(await synthesizeSpeech({text:'నేను TARA.',language:'te'},{GEMINI_API_KEY:'secret'},fake),{audio:wav.toString('base64'),mime:'audio/wav'})
})

