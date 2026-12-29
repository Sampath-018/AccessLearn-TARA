import {connectDatabase} from '../server/db.mjs'
import {edition} from '../server/config.mjs'
import {seedCourses} from '../server/seed.mjs'
import {reportDatabaseError} from '../server/database-errors.mjs'
if(edition<4){console.log('Account Version uses a read-only sample catalogue. Database course seeding begins in Learning Version.');process.exit(0)}
let db
try{db=connectDatabase();console.log('Added '+await seedCourses(db,edition)+' sample courses. Existing course records were not changed.')}
catch(e){reportDatabaseError(e,'Seeding failed');process.exitCode=1}
finally{await db?.close()}
