import { createHash, createPublicKey, randomUUID, verify } from 'node:crypto'
import { z } from 'zod'
import { HttpError, cookieToken, makeToken, tokenHash, recordActivity } from './security.mjs'

const authorizationEndpoint = 'https://accounts.google.com/o/oauth2/v2/auth'
const tokenEndpoint = 'https://oauth2.googleapis.com/token'
const keysEndpoint = 'https://www.googleapis.com/oauth2/v3/certs'
const oauthCookie = 'accesslearn_google_state'
const callbackPath = '/api/auth/google/callback'
const statePath = '/api/auth/google'
export const GOOGLE_ONLY_PASSWORD = 'google-only'

export function googleConfig(env, origins, production) {
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim()
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim()
  const redirectUri = env.GOOGLE_OAUTH_REDIRECT_URI?.trim()
  if (!clientId || !clientSecret || !redirectUri) return null
  try {
    const uri = new URL(redirectUri)
    if (!origins.includes(uri.origin) || uri.pathname !== callbackPath || uri.search || uri.hash || uri.username || uri.password) return null
    if (uri.protocol !== 'https:' && (production || uri.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(uri.hostname))) return null
    if (!clientId.endsWith('.apps.googleusercontent.com')) return null
    return { clientId, clientSecret, redirectUri: uri.href, origin: uri.origin }
  } catch { return null }
}

export function safeStudentReturn(value) {
  return typeof value === 'string' && value.length <= 250 && /^\/(?:courses\/[a-f0-9-]{36}|student(?:\/[a-z0-9-]+)*)$/i.test(value)
    ? value : '/student/dashboard'
}

function decodePart(part) {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Error('Invalid ID token')
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
}

// Verify the signed ID token locally using Google's HTTPS JWKS, not user-supplied profile data.
export function verifyGoogleIdToken(token, jwks, clientId, nonce, now = Math.floor(Date.now() / 1000)) {
  if (typeof token !== 'string' || token.length > 20000) throw new Error('Invalid ID token')
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Invalid ID token')
  const [h, p, sig] = parts
  const header = decodePart(h), claims = decodePart(p)
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !/^[A-Za-z0-9_-]+$/.test(sig)) throw new Error('Invalid token signature')
  const key = jwks.keys?.find(k => k.kid === header.kid && k.kty === 'RSA' && (!k.alg || k.alg === 'RS256') && (!k.use || k.use === 'sig'))
  if (!key || !verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({key,format:'jwk'}), Buffer.from(sig,'base64url'))) throw new Error('Invalid token signature')
  if (!['https://accounts.google.com','accounts.google.com'].includes(claims.iss) || claims.aud !== clientId || (claims.azp && claims.azp !== clientId) || claims.nonce !== nonce || !Number.isFinite(claims.exp) || claims.exp <= now || !Number.isFinite(claims.iat) || claims.iat > now+60 || claims.iat < now-3600 || claims.email_verified !== true) throw new Error('Invalid or unverified Google identity')
  const email=z.string().trim().email().max(254).parse(claims.email).toLowerCase()
  const subject=z.string().min(1).max(255).parse(claims.sub)
  const name=typeof claims.name==='string' ? claims.name.trim().slice(0,100) : ''
  return { subject, email, name:name.length>=2?name:email.split('@')[0].slice(0,100).padEnd(2,' ') }
}

export function googleProvider(config, fetcher=fetch) {
  let keys, expires=0
  async function getKeys(force=false) {
    if (!force && keys && Date.now()<expires) return keys
    const r=await fetcher(keysEndpoint,{signal:AbortSignal.timeout(10000),redirect:'error'})
    if (!r.ok) throw new Error('Google key service unavailable')
    keys=await r.json(); expires=Date.now()+300000
    return keys
  }
  return async (code, attempt) => {
    const r=await fetcher(tokenEndpoint,{method:'POST',signal:AbortSignal.timeout(10000),redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:config.redirectUri,grant_type:'authorization_code',code_verifier:attempt.verifier})})
    if (!r.ok) throw new Error('Google token exchange failed')
    const {id_token}=await r.json()
    let jwks=await getKeys()
    const kid=decodePart(id_token.split('.')[0]).kid
    if (!jwks.keys?.some(k=>k.kid===kid)) jwks=await getKeys(true)
    return verifyGoogleIdToken(id_token,jwks,config.clientId,attempt.nonce)
  }
}

// Account linking requires a live locally authenticated student session plus a
// verified matching email. Never link an administrator or a password account by email alone.
export async function resolveGoogleAccount(db, identity, attempt, config) {
  return db.transaction(async tx=>{
    await tx.query('SELECT pg_advisory_xact_lock(682)')
    const linked=(await tx.query('SELECT u.* FROM users u JOIN google_identities g ON g.user_id=u.id WHERE g.subject=$1',[identity.subject])).rows[0]
    if(attempt.link_user_id){
      const user=(await tx.query('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=$1 AND s.token_hash=$2 AND s.expires_at>now() AND u.active=true AND u.role=\'student\'',[attempt.link_user_id,attempt.link_session_hash])).rows[0]
      if(!user || user.email!==identity.email || (linked&&linked.id!==user.id)) throw new HttpError(403,'link_mismatch')
      const other=(await tx.query('SELECT subject FROM google_identities WHERE user_id=$1',[user.id])).rows[0]
      if(other&&other.subject!==identity.subject) throw new HttpError(409,'already_linked')
      if(!other) await tx.query('INSERT INTO google_identities(subject,user_id) VALUES($1,$2)',[identity.subject,user.id])
      return user
    }
    if(linked){
      if(!linked.active || linked.role!=='student' || linked.email!==identity.email) throw new HttpError(403,'account_unavailable')
      return linked
    }
    const existing=(await tx.query('SELECT id FROM users WHERE email=$1',[identity.email])).rows[0]
    if(existing) throw new HttpError(409,'link_required')
    if(!config.allowRegistration) throw new HttpError(403,'registration_closed')
    const user=(await tx.query("INSERT INTO users(id,name,email,password_hash,role) VALUES($1,$2,$3,$4,'student') RETURNING *",[randomUUID(),identity.name,identity.email,GOOGLE_ONLY_PASSWORD])).rows[0]
    await tx.query('INSERT INTO google_identities(subject,user_id) VALUES($1,$2)',[identity.subject,user.id])
    await recordActivity(tx,config.edition,user.id,'account.register.google',user.id)
    return user
  })
}

const errors=new Set(['link_required','link_mismatch','already_linked','account_unavailable','registration_closed'])
const cookieOptions=production=>({httpOnly:true,secure:production,sameSite:'lax',path:statePath})
function readState(req) {
  const raw=req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith(oauthCookie+'='))?.split('=')[1]
  return raw&&/^[a-f0-9]{64}$/.test(raw)?raw:null
}

export function installGoogleAuth(app,db,config,authLimit,establish) {
  const google=config.edition>=9 ? (config.google ?? googleConfig(process.env,config.origins,config.production)) : null
  const exchange=google ? config.googleExchange ?? googleProvider(google) : null
  app.get('/api/auth/google/status',async(req,res)=>{
    const user=req.user
    const row=config.edition>=9&&user?.role==='student'?(await db.query('SELECT u.password_hash, g.subject FROM users u LEFT JOIN google_identities g ON g.user_id=u.id WHERE u.id=$1',[user.id])).rows[0]:null
    res.json({enabled:!!google,origin:google?.origin??null,linked:!!row?.subject,passwordAvailable:row?.password_hash!==GOOGLE_ONLY_PASSWORD})
  })
  app.post('/api/auth/google/start',authLimit,async(req,res)=>{
    if(!google) throw new HttpError(503,'Google sign-in has not been configured.')
    if(req.get('origin')!==google.origin) throw new HttpError(400,'Open AccessLearn at '+google.origin+' to sign in with Google.')
    const body=z.object({returnTo:z.string().max(250).optional(),link:z.boolean().optional()}).strict().parse(req.body)
    const old=cookieToken(req)
    if(body.link&&(!req.user||req.user.role!=='student'||!old))throw new HttpError(403,'Sign in to your existing student account first.')
    const state=makeToken(), verifier=makeToken(), nonce=makeToken()
    await db.transaction(async tx=>{
      await tx.query('DELETE FROM google_oauth_attempts WHERE expires_at<now()')
      await tx.query("INSERT INTO google_oauth_attempts(state_hash,verifier,nonce,return_to,link_user_id,link_session_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6,now()+interval '10 minutes')",[tokenHash(state),verifier,nonce,safeStudentReturn(body.returnTo),body.link?req.user.id:null,body.link?tokenHash(old):null])
    })
    res.cookie(oauthCookie,state,{...cookieOptions(config.production),maxAge:600000})
    const url=new URL(authorizationEndpoint)
    url.search=new URLSearchParams({client_id:google.clientId,redirect_uri:google.redirectUri,response_type:'code',scope:'openid email profile',state,nonce,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'}).toString()
    res.json({url:url.href})
  })
  app.get(callbackPath,authLimit,async(req,res)=>{
    res.set('Referrer-Policy','no-referrer')
    const fail=reason=>res.redirect(303,'/login?google='+reason)
    if(!google)return fail('unavailable')
    const state=readState(req)
    res.clearCookie(oauthCookie,cookieOptions(config.production))
    if(!state||req.query.state!==state)return fail('invalid_state')
    try{
      const attempt=(await db.query('DELETE FROM google_oauth_attempts WHERE state_hash=$1 AND expires_at>now() RETURNING *',[tokenHash(state)])).rows[0]
      if(!attempt)return fail('invalid_state')
      if(req.query.error)return fail('cancelled')
      if(typeof req.query.code!=='string'||req.query.code.length>4096||!req.query.code)return fail('failed')
      const identity=await exchange(req.query.code,attempt)
      const user=await resolveGoogleAccount(db,identity,attempt,config)
      await establish(req,res,user,attempt.link_user_id?'/student/profile?google=linked':attempt.return_to,attempt.link_session_hash)
    }catch(e){return fail(errors.has(e.message)?e.message:'failed')}
  })
}
