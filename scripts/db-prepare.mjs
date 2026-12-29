import {stageName} from '../shared/stages.mjs'
import {connectDatabase} from '../server/db.mjs'
import {edition} from '../server/config.mjs'
import {migrate} from '../server/migrations.mjs'
import {seedCourses} from '../server/seed.mjs'
import {assertDatabaseReady} from '../server/readiness.mjs'
import {reportDatabaseError} from '../server/database-errors.mjs'
let db
try{
 if(edition<3)console.log('Base Version uses the temporary demo. No database setup is needed.')
 else{
  db=connectDatabase()
  await migrate(db,edition)
  const added=await seedCourses(db,edition)
  await assertDatabaseReady(db,edition)
  console.log('Database ready for '+stageName(edition)+'. Added '+added+' sample courses. Existing accounts, progress and course edits are preserved.')
  console.log('Run npm.cmd run admin:create only if you have not created an administrator, then npm.cmd run dev.')
 }
}catch(error){reportDatabaseError(error,'Database preparation failed');process.exitCode=1}
finally{await db?.close()}
