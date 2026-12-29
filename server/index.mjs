import {connectDatabase} from './db.mjs'
import {configFromEnv} from './config.mjs'
import {createApp} from './app.mjs'
import {assertDatabaseReady} from './readiness.mjs'
import {reportDatabaseError} from './database-errors.mjs'
let db
try{
 const config=configFromEnv()
 if(config.edition<3)throw new Error('Base Version uses the frontend demo. Use npm.cmd run dev.')
 db=connectDatabase()
 await assertDatabaseReady(db,config.edition)
 const server=createApp(db,config).listen(config.port,'0.0.0.0')
 await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)})
 console.log('AccessLearn API and production website: http://localhost:'+config.port)
 process.send?.({type:'accesslearn-ready'})
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await db.close();process.exit(0)}))
}catch(error){
 if(error.code==='EADDRINUSE')console.error('The API port is already in use. Stop the other AccessLearn terminal with Ctrl+C, then run this version again.')
 else if(!db&&!error.code)console.error('Startup failed:',error.message)
 else reportDatabaseError(error,'Startup stopped')
 await db?.close();process.exitCode=1
}
