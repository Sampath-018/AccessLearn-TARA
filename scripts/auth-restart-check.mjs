import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtemp,rm} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createServer} from 'node:http'
import {chromium} from 'playwright-core'
import {browserPath} from './browser-host.mjs'
import {openPracticeDatabase} from '../server/practice.mjs'
import {createApp} from '../server/app.mjs'

const root=await mkdtemp(join(tmpdir(),'accesslearn-auth-test-'))
const data=join(root,'database'),profile=join(root,'chrome-profile')
let db,server,port,context,base
async function startServer(){
  db=await openPracticeDatabase(data)
  server=createServer()
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port||0,'127.0.0.1',ok)})
  port=server.address().port;base='http://127.0.0.1:'+port
  const google={clientId:'fixture.apps.googleusercontent.com',clientSecret:'test-only',redirectUri:base+'/api/auth/google/callback',origin:base}
  server.on('request',createApp(db,{edition:9,production:false,origins:[base],trustProxy:0,allowRegistration:true,staticDir:resolve('dist'),google,googleExchange:async()=>({subject:'browser-fixture-google',email:'google-browser@example.test',name:'Google Browser Fixture'})}))
}
async function stopServer(){if(server){await new Promise(ok=>server.close(ok));server=null}if(db){await db.close();db=null}}
const browsers=[['Chrome',browserPath()]]
const brave=[process.env.BRAVE_PATH, ...[process.env.PROGRAMFILES,process.env['PROGRAMFILES(X86)'],process.env.LOCALAPPDATA].filter(Boolean).map(p=>join(p,'BraveSoftware','Brave-Browser','Application','brave.exe'))].find(p=>p&&existsSync(p))
if(brave)browsers.push(['Brave',brave]);else console.log('SKIP Brave: executable not available; Chrome/Chromium coverage only.')
try{
  await startServer()
  for(const [name,executablePath] of browsers){
    const directory=profile+'-'+name, email=`${name.toLowerCase()}-${randomUUID()}@example.test`,password='Restart-fixture-password!'
    const launch=()=>chromium.launchPersistentContext(directory,{executablePath,headless:true,args:['--disable-gpu','--disable-dev-shm-usage'],viewport:{width:1280,height:800}})
    context=await launch();let page=context.pages()[0]||await context.newPage()
    await page.goto(base+'/register')
    await page.getByLabel('Full name',{exact:true}).fill('Restart Fixture')
    await page.getByLabel('Email',{exact:true}).fill(email)
    await page.getByLabel('Password',{exact:true}).fill(password)
    await page.getByRole('button',{name:'Create account',exact:true}).click()
    await page.waitForURL('**/student/dashboard');await page.getByRole('heading',{name:'Welcome, Restart'}).waitFor()
    await page.reload();await page.getByRole('heading',{name:'Welcome, Restart'}).waitFor()
    await context.close();context=null
    context=await launch();page=context.pages()[0]||await context.newPage()
    await page.goto(base+'/student/dashboard');await page.getByRole('heading',{name:'Welcome, Restart'}).waitFor()
    await context.close();context=null
    await stopServer();await startServer()
    context=await launch();page=context.pages()[0]||await context.newPage()
    await page.goto(base+'/student/dashboard');await page.getByRole('heading',{name:'Welcome, Restart'}).waitFor()
    await page.route('**/api/preferences',route=>route.fulfill({status:503,contentType:'application/json',body:'{"error":"fixture preference outage"}'}))
    await page.reload();await page.getByRole('heading',{name:'Welcome, Restart'}).waitFor()
    await page.unroute('**/api/preferences')
    await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.waitForURL('**/login')
    await page.goto(base+'/student/dashboard');await page.waitForURL('**/login')
    await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill(password)
    await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL('**/student/dashboard')
    await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.waitForURL('**/login')
    console.log('PASS '+name+': email sign-up, login, logout, refresh, complete browser restart, server/database restart and preferences outage')
    // Only Google is replaced by a deterministic test fixture. The real browser button,
    // API start, state cookie, callback, account creation and session navigation run unchanged.
    await page.route('https://accounts.google.com/o/oauth2/v2/auth?**',route=>{
      const state=new URL(route.request().url()).searchParams.get('state')
      return route.fulfill({status:302,headers:{location:base+'/api/auth/google/callback?'+new URLSearchParams({state,code:'browser-fixture'})},body:''})
    })
    await page.getByRole('button',{name:'Continue with Google',exact:true}).click()
    await page.waitForURL('**/student/dashboard');await page.getByRole('heading',{name:'Welcome, Google'}).waitFor()
    await page.reload();await page.getByRole('heading',{name:'Welcome, Google'}).waitFor()
    await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.waitForURL('**/login')
    console.log('PASS '+name+': Google button to OAuth callback and persistent AccessLearn session (test identity only)')
    await context.close();context=null
  }
}finally{
  await context?.close();await stopServer();await rm(root,{recursive:true,force:true})
}
