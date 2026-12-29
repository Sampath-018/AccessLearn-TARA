import {readFile,writeFile} from 'node:fs/promises'
import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {parse} from 'dotenv'
import {connectDatabase} from '../server/db.mjs'
import {reportDatabaseError,DatabaseSetupError} from '../server/database-errors.mjs'
const {version}=JSON.parse(await readFile('edition.json','utf8'))
if(version<3){console.log('Base Version uses the frontend demo. Run npm.cmd run dev.');process.exit(0)}
let existing='',hasExisting=false
try{existing=await readFile('.env','utf8');hasExisting=true}catch(error){if(error.code!=='ENOENT')throw error}
const editing=process.argv.includes('--edit')
if(hasExisting&&!editing){console.log('Your private settings already exist and were kept. Next: npm.cmd run db:prepare. To correct the connection, run npm.cmd run setup -- --edit.');process.exit(0)}
if(!process.stdin.isTTY){console.error('Open Command Prompt in the extracted project folder and run npm.cmd run setup'+(editing?' -- --edit':'')+' interactively. No example password or incomplete settings were saved.');process.exit(1)}
let muted=false,db
const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback()}})
const rl=createInterface({input:process.stdin,output,terminal:true})
try{
 const template=existing||await readFile('.env.example','utf8'),settings=parse(template)
 let current
 try{current=new URL(settings.DATABASE_URL)}catch{}
 const defaults={host:current?.hostname||'localhost',port:current?.port||'5432',database:current?.pathname.slice(1)||'accesslearn',username:current?.username?decodeURIComponent(current.username):'accesslearn'}
 const ask=async(label,value)=>(await rl.question(label+' ['+value+']: ')).trim()||value
 console.log('First create the PostgreSQL accesslearn role and database in pgAdmin. The connection will be tested before saving these settings.')
 const host=await ask('PostgreSQL host',defaults.host)
 const port=await ask('PostgreSQL port',defaults.port)
 const database=await ask('Database name',defaults.database)
 const username=await ask('Database user',defaults.username)
 if(!/^[a-zA-Z0-9.-]+$/.test(host)||!/^\d{1,5}$/.test(port)||Number(port)>65535||Number(port)<1)throw new DatabaseSetupError('DATABASE_CONFIG_INVALID','Enter a valid PostgreSQL host and a port from 1 to 65535.')
 if(!/^[a-zA-Z0-9_]+$/.test(database)||!username)throw new DatabaseSetupError('DATABASE_CONFIG_INVALID','Use a simple database name and a non-empty database user.')
 process.stdout.write('Database user password (hidden; enter it again even when editing): ')
 muted=true;const password=await rl.question('');muted=false;process.stdout.write('\n')
 if(!password)throw new DatabaseSetupError('DATABASE_CONFIG_INVALID','A database-role password is required. Your website login password is separate.')
 const url='postgresql://'+encodeURIComponent(username)+':'+encodeURIComponent(password)+'@'+host+':'+port+'/'+encodeURIComponent(database)
 db=connectDatabase({...settings,DATABASE_URL:url})
 await db.query('SELECT 1')
 const next=/^DATABASE_URL=.*$/m.test(template)?template.replace(/^DATABASE_URL=.*$/m,()=> 'DATABASE_URL='+url):template.trimEnd()+'\nDATABASE_URL='+url+'\n'
 await writeFile('.env',next,{flag:hasExisting?'w':'wx',mode:0o600})
 console.log('PASS: PostgreSQL connection verified. Private settings saved. Next: npm.cmd run db:prepare')
}catch(error){muted=false;reportDatabaseError(error,'Setup stopped');console.error('The previous settings, if any, were kept. Correct the issue and rerun the same setup command.');process.exitCode=1}
finally{muted=false;rl.close();await db?.close()}
