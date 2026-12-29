import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse} from 'dotenv'
import {chromium} from 'playwright-core'
import {browserPath,browserHost} from './browser-host.mjs'
import {detectLanguage} from '../shared/tara-language.mjs'
const live=process.argv.includes('--live')
if(live){
 if(!process.env.TARA_TEST_ENV)throw Error('Set TARA_TEST_ENV to the installed .env path, never the API key.')
 const config=parse(readFileSync(process.env.TARA_TEST_ENV))
 for(const key of ['AIRA_PROVIDER','TARA_PROVIDER','GEMINI_API_KEY','GEMINI_MODEL','GEMINI_VOICE_MODEL','GEMINI_TTS_MODEL','OPENAI_API_KEY','OPENAI_MODEL'])if(config[key])process.env[key]=config[key]
}
const host=await browserHost()
let browser
try{
 host.use('dist')
 browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--disable-gpu']})
 const context=await browser.newContext({viewport:{width:1280,height:800}})
 const headers={Origin:host.url,'X-AccessLearn':'1'}
 const reg=await context.request.post(host.url+'/api/auth/register',{headers,data:{name:'Tara Tester',email:'tara@test.invalid',password:'Test-password-681!'}})
 assert.equal(reg.status(),200)
 const page=await context.newPage(),failures=[],calls=[]
 page.on('pageerror',e=>failures.push(e.message))
 const examples=[
 ['Hi TARA, how are you?','Hey! I am TARA. How is your day going?','en'],
 ['Tell me something interesting.','Octopuses have three hearts.','en'],
 ['Explain React in simple English.','React is a JavaScript library used to build user interfaces.','en'],
 ['నాకు Java అర్థం కావడం లేదు.','పర్లేదు! Java ని చిన్న ఉదాహరణతో నేర్చుకుందాం. నేను TARA.','te'],
 ['TARA, naaku Redux simple ga explain cheyyi.','Redux ante app state ni oka central place lo manage cheyyadam. Nenu TARA, simple ga chepthanu.','mixed']
 ]
 if(!live)await page.route('**/api/aira',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{provider:'Gemini',actionRevision:'tara-agent-5'}})
  const body=route.request().postDataJSON();calls.push(body)
  const item=examples.find(e=>e[0]===body.question)
  assert.ok(item,'only open-ended questions are sent to Gemini')
  return route.fulfill({json:{answer:item[1],language:item[2],generated:true,mode:'Gemini'}})
 })
 // Observe actual TTS utterance input without producing audio on the user's device.
 await page.addInitScript(()=>{
  window.spoken=[]
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Microsoft Neerja Natural',lang:'en-IN',localService:true},{name:'Microsoft Shruti Natural',lang:'te-IN',localService:true}],speak(u){window.spoken.push({text:u.text,lang:u.lang,voice:u.voice?.name});setTimeout(()=>u.onend?.(),20)},cancel(){}}})
 })
 await page.goto(host.url)
 await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 const assistant=page.getByRole('region',{name:'TARA AI assistant'}),log=assistant.getByRole('log')
 await assistant.getByText('Thoughtful AI for Responsive Assistance',{exact:true}).waitFor()
 assert.equal(await assistant.getByLabel('Dictation language').inputValue(),'auto')
 const provider=await (await context.request.get(host.url+'/api/aira')).json()
 if(live&&!provider.provider){console.log('LIVE PROVIDER NOT CONFIGURED; testing app controls only.')}
 if(!live||provider.provider){
  const button=assistant.getByRole('button',{name:'Use '+(live?provider.provider:'Gemini')+' AI'})
  await button.click()
 }
 async function send(q){
  await assistant.getByRole('textbox',{name:'Message TARA'}).fill(q)
  await assistant.getByRole('button',{name:'Send question'}).click()
 }
 let liveOK=0,liveFailure=false
 if(!live||provider.provider){
  for(const [question,expected,language] of examples){
   const response=page.waitForResponse(r=>r.url().endsWith('/api/aira')&&r.request().method()==='POST',{timeout:45000})
   await send(question)
   const http=await response
   const answer=http.headers()['content-type']?.includes('application/x-ndjson')?JSON.parse((await http.text()).trim().split('\n').at(-1)).data:await http.json()
   await log.getByText(answer.answer,{exact:true}).last().waitFor()
   await assistant.getByRole('button',{name:'Send question'}).waitFor()
   if(!answer.generated){
    console.log('LIVE AI NOT VERIFIED: '+String(answer.answer||'Provider unavailable').slice(0,200))
    liveFailure=true;break
   }
   liveOK++
   if(!live){
    assert.equal(answer.answer,expected)
    assert.equal(await log.locator('article').last().locator('p').getAttribute('lang'),language==='mixed'?'te-Latn':language)
   }
   console.log((live?'LIVE':'SIMULATED PROVIDER')+' question '+liveOK+': expected '+language+', detected '+detectLanguage(answer.answer)+'; generated reply received')
  }
 }
 if(!live){
  assert.equal(calls.length,5);assert.equal(calls[4].history.length,4)
  assert.equal(calls[4].history.at(-1).question,examples[3][0])
  // English and Telugu self-name are normalized only for the utterance.
  await log.getByText(examples[0][1],{exact:true}).locator('..').getByRole('button',{name:'Read reply aloud'}).click()
  await page.waitForFunction(()=>window.spoken.length===1)
  await log.getByText(examples[3][1],{exact:true}).locator('..').getByRole('button',{name:'Read reply aloud'}).click()
  await page.waitForFunction(()=>window.spoken.length===2)
  const spoken=await page.evaluate(()=>window.spoken)
  assert.ok(spoken[0].text.includes('Tara')&&!spoken[0].text.includes('TARA'))
  assert.ok(spoken[1].text.includes('తారా')&&!spoken[1].text.includes('TARA'))
  assert.equal(spoken[1].lang,'te-IN')
  console.log('PASS: English and Telugu pronunciation text and voice selection')
 }
 const actions=[
 ['Open Courses.',()=>page.waitForURL('**/courses'),'Opened Courses.'],
 ['Open Accessibility Settings.',()=>page.waitForURL('**/student/accessibility'),'Opened Accessibility Settings.'],
 ['Increase font size.',()=>page.waitForFunction(()=>document.documentElement.style.fontSize==='17.6px'),'Text size is now 110%.'],
 ['Enable high contrast.',()=>page.waitForFunction(()=>document.documentElement.classList.contains('high-contrast')),'High contrast enabled.'],
 ['తారా, font size పెంచు.',()=>page.waitForFunction(()=>document.documentElement.style.fontSize==='19.2px'),'అక్షరాల పరిమాణం ఇప్పుడు 120%.']
 ]
 for(const [q,verify,reply] of actions){
  await send(q);await verify();await log.getByText(reply,{exact:true}).last().waitFor()
  console.log('PASS actual local control: '+q)
 }
 if(!live)assert.equal(calls.length,5)
 if(live&&provider.provider==='Gemini'&&!liveFailure){
  // A short synthesized Telugu phrase tests the real audio provider without
  // recording the physical microphone or storing the user's private key.
  const voice=await context.request.post(host.url+'/api/aira/speak',{headers,data:{text:'నేను TARA. నాకు Java అర్థం కావడం లేదు.',language:'te'},timeout:35000})
  if(voice.ok()){
   const output=await voice.json()
   const result=await context.request.post(host.url+'/api/aira/voice',{headers,data:{mime:output.mime,audio:output.audio},timeout:45000})
   const transcript=await result.json()
   console.log(result.ok()?'LIVE SYNTHETIC TELUGU AUDIO: '+(transcript.transcript||'(empty transcript)'):'LIVE TELUGU TRANSCRIPTION FAILED: '+String(transcript.error||'unknown').slice(0,200))
  }else console.log('LIVE TELUGU TTS FAILED: '+String((await voice.json()).error||'unknown').slice(0,200))
 }
 assert.deepEqual(failures,[])
 console.log((live?'LIVE':'INTEGRATION')+' verification complete; '+liveOK+' generated '+(live?'provider':'fixture')+' messages; local routes and Redux verified.')
}finally{await browser?.close();await host.close()}

