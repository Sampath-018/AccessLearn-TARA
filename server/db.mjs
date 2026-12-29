import 'dotenv/config'
import pg from 'pg'
import {DatabaseSetupError,reportDatabaseError} from './database-errors.mjs'
export function databaseOptions(env=process.env){
 if(!env.DATABASE_URL)throw new DatabaseSetupError('DATABASE_CONFIG_MISSING','Database settings are missing. Run npm.cmd run setup in this extracted project folder. If upgrading, copy your private .env from your previous working version first.')
 let url
 try{url=new URL(env.DATABASE_URL);decodeURIComponent(url.password)}catch{throw new DatabaseSetupError('DATABASE_CONFIG_INVALID','The database connection string is invalid. Run npm.cmd run setup -- --edit to enter the settings safely.')}
 if(!['postgres:','postgresql:'].includes(url.protocol)||!url.hostname||!url.username||url.pathname.length<2||!url.password)throw new DatabaseSetupError('DATABASE_CONFIG_INVALID','The database settings require a PostgreSQL host, database, user and password. Run npm.cmd run setup -- --edit.')
 if(decodeURIComponent(url.password)==='CHANGE_ME')throw new DatabaseSetupError('DATABASE_CONFIG_PLACEHOLDER','The example database password has not been replaced. Run npm.cmd run setup -- --edit and enter the accesslearn database-role password.')
 return {connectionString:env.DATABASE_URL,max:10,connectionTimeoutMillis:5000,ssl:env.DATABASE_SSL==='true'?{rejectUnauthorized:true}:false}
}
export function connectDatabase(env=process.env) {
 const pool = new pg.Pool(databaseOptions(env))
 pool.on('error',e=>reportDatabaseError(e,'Database connection error'))
 return {query:(sql,params=[])=>pool.query(sql,params), async transaction(fn) {
  const client=await pool.connect()
  try {await client.query('BEGIN'); const result=await fn(client); await client.query('COMMIT'); return result}
  catch(e){await client.query('ROLLBACK');throw e} finally {client.release()}
 },close:()=>pool.end()}
}
