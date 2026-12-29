import {readFile,readdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {DatabaseSetupError} from './database-errors.mjs'
export async function migrationFiles(edition){
 const folder=new URL('../database/migrations/',import.meta.url)
 // Migration 010 is an additive maintenance update for Campus edition 9.
 const files=(await readdir(folder)).filter(f=>/^\d+.*\.sql$/.test(f)&&(Number(f.split('_')[0])<=edition||(edition>=9&&f==='010_google_identity.sql'))).sort()
 return Promise.all(files.map(async file=>{
  const sql=await readFile(new URL(file,folder),'utf8')
  return {file,version:Number(file.split('_')[0]),sql,checksum:createHash('sha256').update(sql).digest('hex')}
 }))
}
export async function migrate(db,edition,log=console.log){
 await db.query('CREATE TABLE IF NOT EXISTS schema_migrations(version integer PRIMARY KEY,checksum varchar(64) NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())')
 for(const {file,version,sql,checksum} of await migrationFiles(edition)){
  await db.transaction(async tx=>{
   await tx.query('SELECT pg_advisory_xact_lock(681)')
   const existing=(await tx.query('SELECT checksum FROM schema_migrations WHERE version=$1',[version])).rows[0]
   if(existing){if(existing.checksum!==checksum)throw new DatabaseSetupError('DATABASE_MIGRATION_CHANGED','Applied migration '+file+' has changed. Restore the matching original source file; do not rewrite migration history or delete the database.');return}
   await tx.query(sql)
   await tx.query('INSERT INTO schema_migrations(version,checksum) VALUES($1,$2)',[version,checksum])
   log('Applied '+file)
  })
 }
}
