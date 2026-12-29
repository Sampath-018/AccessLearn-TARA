import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign,randomUUID,createHash} from 'node:crypto'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {openPracticeDatabase} from '../server/practice.mjs'
import {createApp} from '../server/app.mjs'
import {googleConfig,googleProvider,verifyGoogleIdToken,GOOGLE_ONLY_PASSWORD} from '../server/google-auth.mjs'
import {hashPassword} from '../server/security.mjs'

const clientId='fixture.apps.googleusercontent.com'
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048})
const jwks={keys:[{...publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256',use:'sig'}]}
const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
function token(nonce,overrides={}){
  const now=Math.floor(Date.now()/1000),payload={iss:'https://accounts.google.com',sub:'student-google-subject',aud:clientId,nonce,exp:now+300,iat:now,email:'google.student@example.test',email_verified:true,name:'Google Test Student',...overrides}
  const body=b64({alg:'RS256',kid:'fixture'})+'.'+b64(payload)
  return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url')
}
test('Google ID tokens require valid signature, issuer, audience, nonce, expiry and verified email',()=>{
  const nonce='test-nonce'
  const valid=token(nonce)
  assert.equal(verifyGoogleIdToken(valid,jwks,clientId,nonce).subject,'student-google-subject')
  for(const overrides of [{iss:'https://wrong.test'},{aud:'wrong'},{nonce:'wrong'},{exp:1},{email_verified:false},{azp:'wrong'}])assert.throws(()=>verifyGoogleIdToken(token(nonce,overrides),jwks,clientId,nonce))
  const parts=valid.split('.');parts[1]=b64({sub:'forged'});assert.throws(()=>verifyGoogleIdToken(parts.join('.'),jwks,clientId,nonce))
  assert.throws(()=>verifyGoogleIdToken(valid,{keys:[]},clientId,nonce))
  assert.equal(googleConfig({GOOGLE_OAUTH_CLIENT_ID:clientId,GOOGLE_OAUTH_CLIENT_SECRET:'fixture',GOOGLE_OAUTH_REDIRECT_URI:'http://evil.test/api/auth/google/callback'},['http://evil.test'],false),null)
})

test('OAuth routes exchange code with PKCE, create/return students, reject replay, link safely, revoke sessions and serve correct SPA cache headers',async()=>{
  const db=await openPracticeDatabase(), server=createServer()
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const origin='http://127.0.0.1:'+server.address().port
  const google={clientId,clientSecret:'fixture-secret',redirectUri:origin+'/api/auth/google/callback',origin}
  let nextIdentity={},nonce,challenge,exchangeCalls=0
  // Test boundary: real auth logic verifies a locally signed fixture using the same
  // token/JWKS code; no real user Google credentials or external network calls.
  const exchange=googleProvider(google,async(url,opts)=>{
    if(url==='https://oauth2.googleapis.com/token'){
      exchangeCalls++
      assert.equal(opts.body.get('client_secret'),'fixture-secret')
      assert.equal(opts.body.get('redirect_uri'),google.redirectUri)
      assert.equal(createHash('sha256').update(opts.body.get('code_verifier')).digest('base64url'),challenge)
      return Response.json({id_token:token(nonce,nextIdentity)})
    }
    assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');return Response.json(jwks)
  })
  server.on('request',createApp(db,{edition:9,production:false,trustProxy:0,allowRegistration:true,origins:[origin],google,googleExchange:exchange,staticDir:'dist'}))
  const cookie=(r,name)=>r.headers.getSetCookie().find(s=>s.startsWith(name+'='))?.split(';')[0]
  const request=(path,{body,cookies,requestOrigin=origin}={})=>fetch(origin+path,{redirect:'manual',method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-AccessLearn':'1',Origin:requestOrigin,...(cookies?{Cookie:cookies}:{})},body:body?JSON.stringify(body):undefined})
  async function start(body={},cookies){
    const response=await request('/api/auth/google/start',{body,cookies});assert.equal(response.status,200)
    const u=new URL((await response.json()).url);assert.equal(u.origin,'https://accounts.google.com');assert.equal(u.searchParams.get('code_challenge_method'),'S256')
    nonce=u.searchParams.get('nonce');challenge=u.searchParams.get('code_challenge')
    return {state:u.searchParams.get('state'),cookie:cookie(response,'accesslearn_google_state')}
  }
  const callback=(attempt,{state=attempt.state,cookies=attempt.cookie,code='test-code'}={})=>request('/api/auth/google/callback?'+new URLSearchParams({state,code}),{cookies})
  try{
    assert.equal((await request('/api/auth/google/start',{body:{},requestOrigin:'https://evil.test'})).status,403)
    let a=await start({returnTo:'https://evil.test'}),r=await callback(a,{state:'wrong'});assert.match(r.headers.get('location'),/invalid_state/);assert.equal(exchangeCalls,0)
    a=await start({returnTo:'/student/courses'});r=await callback(a);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/student/courses');let session=cookie(r,'accesslearn_session');assert.ok(session)
    const u=(await (await request('/api/auth/me',{cookies:session})).json()).user;assert.equal(u.role,'student')
    assert.equal((await db.query('SELECT password_hash FROM users WHERE id=$1',[u.id])).rows[0].password_hash,GOOGLE_ONLY_PASSWORD)
    assert.match((await callback(a)).headers.get('location'),/invalid_state/)
    a=await start();r=await callback(a);assert.equal((await (await request('/api/auth/me',{cookies:cookie(r,'accesslearn_session')})).json()).user.id,u.id)
    await request('/api/auth/logout',{body:{},cookies:session});assert.equal((await (await request('/api/auth/me',{cookies:session})).json()).user,null)
    const id=randomUUID(),admin=randomUUID(),password='Existing-fixture-password!'
    await db.query('INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5)',[id,'Existing student','existing@example.test',await hashPassword(password),'student'])
    await db.query('INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,$5)',[admin,'Administrator','admin@example.test',await hashPassword(password),'admin'])
    nextIdentity={sub:'existing-subject',email:'existing@example.test'}
    a=await start();assert.match((await callback(a)).headers.get('location'),/link_required/)
    r=await request('/api/auth/login',{body:{email:'existing@example.test',password}});session=cookie(r,'accesslearn_session');assert.ok(session)
    a=await start({link:true},session);r=await callback(a);assert.equal(r.headers.get('location'),'/student/profile?google=linked');assert.equal((await (await request('/api/auth/me',{cookies:cookie(r,'accesslearn_session')})).json()).user.id,id)
    assert.equal((await (await request('/api/auth/me',{cookies:session})).json()).user,null,'Link rotates session')
    a=await start();r=await callback(a);assert.equal((await (await request('/api/auth/me',{cookies:cookie(r,'accesslearn_session')})).json()).user.id,id)
    assert.equal((await request('/api/auth/login',{body:{email:'existing@example.test',password}})).status,200)
    nextIdentity={sub:'admin-subject',email:'admin@example.test'};a=await start();assert.match((await callback(a)).headers.get('location'),/link_required/)
    assert.equal(Number((await db.query('SELECT count(*) FROM google_identities')).rows[0].count),2)
    if(process.env.TEST_BUILT_SITE==='1'){
      const route=await request('/student/dashboard');assert.equal(route.status,200);assert.match(route.headers.get('cache-control'),/no-store/)
      const asset=await request('/assets/replaced-chunk.js');assert.equal(asset.status,404);assert.doesNotMatch(asset.headers.get('content-type'),/html/)
    }
  }finally{await new Promise(resolve=>server.close(resolve));await db.close()}
})
