// Integration test. The HTTP fixture verifies the Judge0 contract, not real execution.
// It is used only by this script, never installed as an execution provider.
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { browserHost, browserPath } from './browser-host.mjs'
import {hashPassword} from '../server/security.mjs'
import {unzipSync,strFromU8} from 'fflate'
import {programLanguages} from '../shared/studio.mjs'
const submitted=[], b64=s=>Buffer.from(s).toString('base64')
const fixture=createServer(async(req,res)=>{
 res.setHeader('Content-Type','application/json')
 if(req.method==='POST'&&req.url.startsWith('/submissions?')){
  const chunks=[];for await(const c of req)chunks.push(c)
  const payload=JSON.parse(Buffer.concat(chunks));submitted.push(payload)
  res.end(JSON.stringify({token:'fixture-'+submitted.length}))
 }else if(req.url.startsWith('/submissions/fixture-')){
  const index=Number(req.url.match(/fixture-(\d+)/)[1])-1,payload=submitted[index]
  const code=payload.source_code?Buffer.from(payload.source_code,'base64').toString():''
  const input=Buffer.from(payload.stdin,'base64').toString().trim()
  let record={status:{id:3},stdout:b64(input==='2 8'?'10\n':input==='7 5'?'12\n':'Hello, world!\n'),time:'0.01',memory:1000,exit_code:0}
  if(code.includes('COMPILE_ERROR_FIXTURE'))record={status:{id:6},compile_output:b64('Fixture: compilation diagnostic')}
  if(code.includes('RUNTIME_ERROR_FIXTURE'))record={status:{id:11},stderr:b64('Fixture: runtime diagnostic'),exit_code:1}
  res.end(JSON.stringify(record))
 }else{res.statusCode=404;res.end('{}')}
})
fixture.listen(0,'127.0.0.1');await once(fixture,'listening')
process.env.JUDGE0_URL='http://127.0.0.1:'+fixture.address().port
const host=await browserHost();host.use('dist')
const browser=await chromium.launch({executablePath:browserPath(),headless:true,args:['--disable-gpu']})
const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
page.setDefaultTimeout(12000)
const errors=[];page.on('pageerror',e=>errors.push(e.message))
page.on('dialog',d=>d.accept())
const button=n=>page.getByRole('button',{name:n,exact:typeof n==='string'})
const label=n=>page.getByLabel(n,{exact:true})
const text=t=>page.getByText(t,{exact:true}).first().waitFor()
try{
 await page.goto(host.url+'/studio')
 await label('Programming language').selectOption('python')
 await button('Run').click();await text('Sign in to compile and execute programs.')
 assert.equal(submitted.length,0)
 const password=randomUUID()
 await host.db.query("INSERT INTO users(id,name,email,password_hash,role) VALUES($1,'Studio Tester','studio-test@example.invalid',$2,'student')",[randomUUID(),await hashPassword(password)])
 const login=await page.request.post(host.url+'/api/auth/login',{headers:{Origin:host.url,'X-AccessLearn':'1'},data:{email:'studio-test@example.invalid',password}})
 assert.equal(login.status(),200)
 // Sign-in is isolated from real accounts. Only API availability is mocked for TARA.
 let aiRequest
 await page.route('**/api/aira',async route=>{
  if(route.request().method()==='GET')await route.fulfill({json:{provider:'Gemini',actionRevision:'tara-agent-5'}})
  else{aiRequest=route.request().postDataJSON();await route.fulfill({json:{answer:'Test fixture: explanation received.',mode:'Gemini',generated:true,sources:[]}})}
 })
 await page.goto(host.url+'/studio')
 for(const language of ['c','cpp','java','python']){
  await label('Programming language').selectOption(language)
  await label('Practice sample').selectOption('2')
  await label('Standard input 1').fill('7 5\n')
  if(language==='c'){
   await button('+ Add test case').click()
   await label('Standard input 2').fill('2 8\n')
  }
  await button('Run').click()
  await text('12')
  await button('Run').waitFor();assert.equal(await button('Run').isEnabled(),true)
  assert.equal(submitted.at(-1).language_id,({c:50,cpp:54,java:62,python:71})[language])
  assert.equal(submitted.at(-1).enable_network,false)
  if(language==='c')await text('10')
  await page.getByRole('button',{name:'Ask TARA',exact:true}).waitFor()
 }
 // Account save, source download, ZIP and reopen.
 await label('Project name').fill('Python practice')
 await button(/^Save/).click();await text('Saved to your account')
 const [source]=await Promise.all([page.waitForEvent('download'),button('Source').click()])
 assert.equal(source.suggestedFilename(),'main.py')
 assert.match(await readFile(await source.path(),'utf8'),/input\(\)/)
 const [archive]=await Promise.all([page.waitForEvent('download'),button('Download ZIP').click()])
 const files=unzipSync(await readFile(await archive.path()))
 assert.match(strFromU8(files['main.py']),/input\(\)/)
 await page.reload();await text('Project opened')
 assert.equal(await label('Programming language').inputValue(),'python')
 assert.equal(await label('Project name').inputValue(),'Python practice')
 // Verify code attached to current assistant, shared only after opt-in and Send.
 await button('Ask TARA').click();await text('Attached: main.py');assert.equal(aiRequest,undefined)
 await button('Use Gemini AI').click()
 await button('Send question').click()
 await text('Test fixture: explanation received.')
 assert.match(aiRequest.studio.source,/input\(\)/)
 assert.equal(aiRequest.studio.language,'python')
 await button('Close assistant').click()
 // Light/dark editor changes preserve text, and find uses the actual editor.
 await label('Editor theme').selectOption('vs')
 await button('Find in file').click()
 await page.locator('.cm-search input[name=search], .find-widget').first().waitFor()
 await page.keyboard.press('Escape')
 await label('Editor theme').selectOption('vs-dark')
 // Fixture diagnostics verify how actual compiler error fields reach the UI.
 const typeCode=async code=>{const editor=page.locator('.cm-content, .monaco-editor textarea.inputarea').first();await editor.click();await page.keyboard.press('ControlOrMeta+a');await page.keyboard.insertText(code)}
 await typeCode('# COMPILE_ERROR_FIXTURE\n');await button('Run').click();await text('Fixture: compilation diagnostic')
 await typeCode('# RUNTIME_ERROR_FIXTURE\n');await button('Run').click();await text('Fixture: runtime diagnostic')
 // Real browser layout, including narrow mobile viewport.
 for(const width of [1440,768,375,320]){
  await page.setViewportSize({width,height:850})
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 await page.setViewportSize({width:1440,height:900})
 await page.evaluate((await readFile('node_modules/axe-core/axe.min.js','utf8'))+';void 0')
 const violations=await page.evaluate(async()=>{const result=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))})
 assert.deepEqual(violations,[])
 assert.deepEqual(errors,[])
 const mobile=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:2})
 try{await mobile.goto(host.url+'/studio');await mobile.getByLabel('Programming language').selectOption('python');const source=mobile.getByRole('textbox',{name:'Edit main.py'});await source.fill('print(42)');assert.equal(await source.inputValue(),'print(42)');assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),375)}finally{await mobile.close()}
 console.log('PASS 4 language selectors, real HTTP submission flow to fixture, 2 input cases, sign-in guard, account save/reopen, source/ZIP downloads, opt-in TARA payload, find, themes, compile/runtime error display, touch editor, narrow layouts, axe, no exceptions')
}catch(e){console.error('UI status:',await page.locator('.studio-status').innerText().catch(()=>''),'Error:',await page.locator('.studio-error').innerText({timeout:1000}).catch(()=>''));console.error('Project name:',await label('Project name').inputValue().catch(()=>''));console.error('Page errors:',errors);await page.screenshot({path:'../studio-program-debug.png',fullPage:true}).catch(()=>{});throw e}finally{await browser.close();await host.close();await new Promise(r=>fixture.close(r))}

