// Integration check uses the real HTTP route, client and local database,
// with a controlled provider stream (no API key or paid calls required).
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {browserHost,browserPath} from './browser-host.mjs'
const previous=globalThis.fetch,envBefore=process.env.AIRA_PROVIDER,keyBefore=process.env.GEMINI_API_KEY,taraBefore=process.env.TARA_PROVIDER
process.env.AIRA_PROVIDER='gemini';process.env.TARA_PROVIDER='gemini';process.env.GEMINI_API_KEY='integration-fixture-only'
let release,first=true
const calls=[],encoder=new TextEncoder()
const frame=(text,reason)=>encoder.encode('data: '+JSON.stringify({candidates:[{content:{parts:[{text}]},...(reason?{finishReason:reason}:{})}]})+'\n\n')
globalThis.fetch=async(url,options)=>{
 if(!String(url).startsWith('https://generativelanguage.googleapis.com/'))return previous(url,options)
 assert.match(url,/:streamGenerateContent\?alt=sse$/)
 const input=JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);calls.push(input)
 const answer=input.query.includes('Redux')?'Redux ante app state ni manage cheyyadam.':input.query.includes('\u0c1c\u0c3e\u0c35\u0c3e')?'\u0c1c\u0c3e\u0c35\u0c3e \u0c12\u0c15 programming language.':'A helpful answer from the controlled provider.'
 return new Response(new ReadableStream({start(controller){
  if(first){first=false;controller.enqueue(frame('A helpful '));release=()=>{controller.enqueue(frame('answer from the controlled provider.','STOP'));controller.close()}}
  else {controller.enqueue(frame(answer,'STOP'));controller.close()}
 }}),{headers:{'Content-Type':'text/event-stream'}})
}
const host=await browserHost();let browser
try{
 host.use('dist')
 browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--disable-gpu']})
 const context=await browser.newContext({viewport:{width:1280,height:800}})
 const headers={Origin:host.url,'X-AccessLearn':'1'}
 const reg=await context.request.post(host.url+'/api/auth/register',{headers,data:{name:'TARA Speed Test',email:'tara-intelligence@test.invalid',password:'Test-password-681!'}})
 assert.equal(reg.status(),200)
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.goto(host.url);await page.getByRole('button',{name:'Ask TARA AI assistant'}).click()
 const assistant=page.getByRole('region',{name:'TARA AI assistant'}),log=assistant.getByRole('log')
 await assistant.getByRole('button',{name:'Use Gemini AI'}).click()
 async function send(q){await assistant.getByLabel('Message TARA').fill(q);await assistant.getByRole('button',{name:'Send question'}).click()}
 const start=Date.now();await send('Hi TARA, how are you?')
 await log.getByLabel('Response arriving').getByText('A helpful',{exact:false}).waitFor()
 console.log('PASS: first streamed text visible before provider finishes; controlled first-chunk latency '+(Date.now()-start)+'ms')
 const finishFirst=release;release=null;finishFirst();await log.getByText('A helpful answer from the controlled provider.',{exact:true}).waitFor()
 for(const q of ['Tell me about React','Explain more simply','Tell me a joke','What is Python?','\u0c1c\u0c3e\u0c35\u0c3e \u0c05\u0c02\u0c1f\u0c47 \u0c0f\u0c2e\u0c3f\u0c1f\u0c3f?','TARA, naaku Redux simple ga explain cheyyi.']){
  await assistant.getByRole('button',{name:'Send question'}).waitFor();await send(q);await page.waitForFunction(()=>!document.querySelector('[aria-label="Response arriving"]')&&!document.querySelector('.aira-feed p[role="status"]'))
 }
 await log.getByText('Redux ante app state ni manage cheyyadam.').waitFor();assert.ok(calls.at(-1).history.length>=6)
 assert.ok(calls.every(c=>c.passages.length===0),'general conversations skip database passages')
 const before=calls.length
 await send('TARA, courses ki vellandi');await page.waitForURL('**/courses');await log.getByText('Courses page open chesanu.').waitFor()
 await send('Font size penchandi');await page.waitForFunction(()=>document.documentElement.style.fontSize==='17.6px')
 await send('A little more');await page.waitForFunction(()=>document.documentElement.style.fontSize==='19.2px')
 await send('Enable high contrast');await page.waitForFunction(()=>document.documentElement.classList.contains('high-contrast'))
 assert.equal(calls.length,before);assert.deepEqual(errors,[])
 console.log('PASS: seven conversational turns, multilingual responses, retained six exchanges, real route and Redux changes without provider calls.')
}finally{
 release?.();await browser?.close();await host.close();globalThis.fetch=previous
 for(const [k,v] of [['AIRA_PROVIDER',envBefore],['TARA_PROVIDER',taraBefore],['GEMINI_API_KEY',keyBefore]])if(v===undefined)delete process.env[k];else process.env[k]=v
}
