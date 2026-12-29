import {randomBytes,scrypt as scryptCallback,timingSafeEqual,createHash} from 'node:crypto'
import {promisify} from 'node:util'
const scrypt=promisify(scryptCallback)
export async function hashPassword(password) {
 const salt=randomBytes(16).toString('hex')
 const key=await scrypt(password,salt,64)
 return 'scrypt:'+salt+':'+key.toString('hex')
}
export async function verifyPassword(password,hash) {
 const [method,salt,encoded]=(hash||'').split(':')
 if(method!=='scrypt'||!salt||!encoded)return false
 const expected=Buffer.from(encoded,'hex'),actual=await scrypt(password,salt,64)
 return expected.length===actual.length&&timingSafeEqual(expected,actual)
}
export const tokenHash=value=>createHash('sha256').update(value).digest('hex')
export const makeToken=()=>randomBytes(32).toString('hex')
export function cookieToken(req) {
 const raw=req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith('accesslearn_session='))?.split('=')[1]
 return raw&&/^[a-f0-9]{64}$/.test(raw)?raw:null
}
export function setSessionCookie(res,token,production,clear=false) {
 // Lax permits top-level browser navigation from an external link / OAuth callback.
 // Mutating API requests still require a trusted Origin and same-origin JSON header.
 res.cookie('accesslearn_session',clear?'':token,{httpOnly:true,secure:production,sameSite:'lax',path:'/',maxAge:clear?0:12*60*60*1000})
}
export class HttpError extends Error { constructor(status,message){super(message);this.status=status} }
export const requireUser=(req,res,next)=>req.user?next():next(new HttpError(401,'Please sign in.'))
export const requireAdmin=(req,res,next)=>req.user?.role==='admin'?next():next(new HttpError(req.user?403:401,'Administrator access required.'))
export const requireEdition=n=>(req,res,next)=>req.app.locals.edition>=n?next():next(new HttpError(404,'To be done. This feature is a pending implementation task in this project stage.'))
export async function recordActivity(db,edition,userId,action,entityId=null,detail={}) {
 if(edition<6)return
 await db.query('INSERT INTO audit_history(actor_id,action,entity_id,detail) VALUES($1,$2,$3,$4)',[userId,action,entityId,detail])
}
