import {chromium} from 'playwright-core'
import {browserPath,browserHost} from './browser-host.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:browserPath(),headless:true})
try {
 const host=await browserHost()
 try {
 host.use('dist')
 const page=await browser.newPage()
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>console.error(e.message))
 await page.addInitScript(()=>{
   window.SpeechRecognition=class {
     start(){window.recognition=this}
     abort(){this.onend()}
   }
 })
 const button=name=>page.getByRole('button',{name,exact:true})
 const response=await page.goto(host.url+'/login')
 assert.match((await response.allHeaders())['permissions-policy'],/microphone=\(self\)/)
 const pw=page.locator('#auth-password')
 await pw.fill('demo-value')
 for(const [name,type] of [['Show password','text'],['Hide password','password']]){
  await button(name).click()
  assert.equal(await pw.getAttribute('type'),type)
  assert.equal(await pw.inputValue(),'demo-value')
 }
 await button('Ask AIRA study assistant').click()
 for(const [width,height] of [[1280,850],[375,740]]){
  await page.setViewportSize({width,height})
  if(process.env.AIRA_SCREENSHOTS) await page.screenshot({path:'aira'+width+'.png'})
  assert(await page.locator('.aira').evaluate(el=>el.scrollWidth<=el.clientWidth))
 }
 await button('Dictate question').click()
 await page.evaluate(()=>{recognition.onresult({results:[[{transcript:'Explain accessibility'}]]});recognition.onend()})
 await page.waitForFunction(()=>document.querySelector('.aira form input').value==='Explain accessibility')
 assert.equal(await page.getByLabel('Message AIRA').inputValue(),'Explain accessibility')
 await button('Send question').click()
 await page.locator('.aira article a').first().waitFor()
 await button('Clear conversation').click()
 await button('Explore courses').click()
 await page.waitForURL('**/courses')
 await page.keyboard.press('Escape')
 await button('Ask AIRA study assistant').waitFor()
 console.log('Password, chat, simulated speech input, course links and navigation passed')
 }finally{await host.close()}
}finally{await browser.close()}



