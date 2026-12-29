export class DatabaseSetupError extends Error {
 constructor(code,message){super(message);this.name='DatabaseSetupError';this.code=code}
}

// SQLSTATE codes remain stable across PostgreSQL versions and language settings.
// Never echo a connection string, password, or a raw driver error to the browser.
export function databaseErrorHelp(error){
 const nested=error?.errors?.find(e=>e.code)||error?.cause
 const code=error?.code||nested?.code||'DATABASE_CHECK_FAILED'
 if(error instanceof DatabaseSetupError)return {code,message:error.message}
 const help={
  ECONNREFUSED:'PostgreSQL is not accepting connections. On Windows, open services.msc and start the PostgreSQL service. Check its port, then run npm.cmd run db:check.',
  ENOTFOUND:'The database host could not be found. Run npm.cmd run setup -- --edit and correct the PostgreSQL host.',
  EAI_AGAIN:'The database host could not be resolved. Check your connection and the host in your private settings.',
  ETIMEDOUT:'The database connection timed out. Check the PostgreSQL service, host, port and network access, then run npm.cmd run db:check.',
  '28P01':'PostgreSQL rejected the database password. Use the accesslearn database-role password, then run npm.cmd run setup -- --edit. This is different from the website login password.',
  '28000':'PostgreSQL rejected the database login. Check that the accesslearn role exists, can log in, and is allowed to connect. Then run npm.cmd run setup -- --edit.',
  '3D000':'The configured database does not exist. In pgAdmin, create the accesslearn database with owner accesslearn, or correct its name with npm.cmd run setup -- --edit.',
  '42501':'The database role lacks a required permission. For the local classroom setup, use the accesslearn database owned by the accesslearn role. Do not grant superuser access to fix this.',
  '42P01':'A required database table is missing. Back up any existing database, then run npm.cmd run db:prepare from the extracted version you are using.',
  '42703':'The database columns do not match this project. Back up the database and run npm.cmd run db:prepare from this version. If this persists, use the matching source and backup; do not delete tables.',
  '42P07':'Tables already exist without matching migration history. Keep this database intact. Use a separate empty database for a fresh installation, or restore a matching source/database backup.',
  '57P03':'PostgreSQL is starting or recovering. Wait until its service is ready, then run npm.cmd run db:check.',
  '53300':'PostgreSQL has no free connection slots. Stop unused copies of AccessLearn and retry.',
 }
 if(help[code])return {code,message:help[code]}
 if(String(code).startsWith('08'))return {code,message:'The PostgreSQL connection was interrupted. Check its service and network connection, then run npm.cmd run db:check.'}
 if(/CERT|TLS|SSL/.test(code)||/certificate|SSL connection/i.test(error?.message||''))return {code:'DATABASE_TLS',message:'Database TLS settings do not match the server. For local PostgreSQL use the documented local settings; for a remote server keep certificate verification enabled and use its required trusted CA.'}
 if(/timeout/i.test(error?.message||''))return {code:'DATABASE_TIMEOUT',message:help.ETIMEDOUT}
 return {code:/^[A-Z0-9_]+$/.test(code)?code:'DATABASE_CHECK_FAILED',message:'The database operation failed. Run npm.cmd run db:check and use the database repair section in IMPLEMENTATION_GUIDE.html. Share the error code if you need help; keep your password and connection string private.'}
}
export function reportDatabaseError(error,context='Database check failed'){
 const {code,message}=databaseErrorHelp(error)
 console.error(context+' ['+code+']\n'+message)
}
