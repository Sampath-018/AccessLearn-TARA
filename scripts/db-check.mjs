import {stageName} from '../shared/stages.mjs'
import {connectDatabase} from '../server/db.mjs'
import {edition} from '../server/config.mjs'
import {assertDatabaseReady,databaseSummary} from '../server/readiness.mjs'
import {reportDatabaseError} from '../server/database-errors.mjs'
let db
try{
 if(edition<3)console.log('Base Version uses the temporary demo. No database setup is needed.')
 else{
  db=connectDatabase()
  await assertDatabaseReady(db,edition)
  console.log('PASS: PostgreSQL connection, migration history and tables are ready for '+stageName(edition)+'.')
  const counts=await databaseSummary(db,edition)
  if(!counts.admins)console.log('Next: npm.cmd run admin:create (no administrator exists yet).')
  if(counts.courses===0)console.log('No courses yet. Run npm.cmd run db:seed for the sample curriculum, or create your own as an administrator.')
 }
}catch(error){reportDatabaseError(error);process.exitCode=1}
finally{await db?.close()}
