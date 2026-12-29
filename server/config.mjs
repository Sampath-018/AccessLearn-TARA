import 'dotenv/config'
import {readFileSync} from 'node:fs'
export const edition = JSON.parse(readFileSync(new URL('../edition.json',import.meta.url))).version
export function configFromEnv() {
 const production = process.env.NODE_ENV === 'production'
 const origins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:3001').split(',').map(x=>x.trim()).filter(Boolean)
 if (production && origins.some(x=>!x.startsWith('https://'))) throw new Error('Production ALLOWED_ORIGINS must use HTTPS.')
 return {edition,production,origins,port:Number(process.env.PORT||3001),allowRegistration:process.env.ALLOW_REGISTRATION!=='false',trustProxy:Number(process.env.TRUST_PROXY||0)}
}

