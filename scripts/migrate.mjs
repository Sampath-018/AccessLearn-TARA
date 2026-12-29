import {stageName} from '../shared/stages.mjs'
import {connectDatabase} from '../server/db.mjs'
import {edition} from '../server/config.mjs'
import {migrate} from '../server/migrations.mjs'
import {reportDatabaseError} from '../server/database-errors.mjs'
if(edition<3){console.log('Base Version does not use a database.');process.exit(0)}
let db
try{db=connectDatabase();await migrate(db,edition);console.log('Database schema is ready for '+stageName(edition)+'.')}
catch(e){reportDatabaseError(e,'Migration failed');process.exitCode=1}
finally{await db?.close()}
