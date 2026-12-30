import {HttpError} from './security.mjs'
import {programLanguages,projectEntry} from '../shared/studio.mjs'
// Piston is a separate local Linux Isolate sandbox, never an in-process interpreter.
// Only use a private loopback endpoint; do not expose its package/admin API publicly.
export function pistonConfig(env){
 if(!env.PISTON_URL?.trim())return null
 const url=new URL(env.PISTON_URL.trim())
 if(url.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.username||url.password||url.search||url.hash||!['','/'].includes(url.pathname))throw Error('Use a private loopback Piston URL.')
 return url.origin
}
const selectors={c:['c'],cpp:['c++','cpp','g++'],java:['java'],python:['python','python3']}
const statusNames={3:'Completed',4:'Wrong answer',5:'Time limit exceeded',6:'Compilation error',11:'Runtime error',13:'Compiler service error',14:'Execution error'}
const limitPlain=s=>typeof s==='string'?(s.length>32768?s.slice(0,32768)+'\n[Output truncated]':s):''
const normalized=s=>s.replace(/\r\n/g,'\n').trimEnd()
function stageStatus(stage){
 if(!stage||typeof stage!=='object')return 13
 if(stage.status==='TO')return 5
 if(stage.status==='XX')return 13
 if(stage.status==='OL'||stage.status==='EL')return 14
 if(stage.status||stage.signal)return 11
 return stage.code===0?3:Number.isInteger(stage.code)?11:13
}
export async function executePiston(payload,{env,request,signal,readJson}){
 let base
 try{base=pistonConfig(env)}catch{throw new HttpError(503,'Piston URL must be a private loopback service.')}
 if(!base)throw new HttpError(503,'Configure PISTON_URL and start the local compiler sandbox.')
 if(payload.language==='java'&&payload.files.filter(file=>file.name.toLowerCase().endsWith('.java')).length>1)throw new HttpError(400,'The local Piston Java 15 runtime runs one Java source file. Put additional non-public classes inside Main.java, or use a configured Judge0 compiler for multiple Java source files.')
 const deadline=AbortSignal.timeout(90000),session=signal?AbortSignal.any([deadline,signal]):deadline
 async function call(path,body){
  session.throwIfAborted()
  let response
  try{response=await request(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.any([session,AbortSignal.timeout(22000)])})}
  catch(e){if(signal?.aborted)throw e;throw new HttpError(502,'Cannot reach the local Piston sandbox. Start Docker and the compiler container, then retry.')}
  if(!response.ok){await response.body?.cancel().catch(()=>{});throw new HttpError(response.status===429?429:502,'Local compiler rejected the execution. Check installed runtimes and service configuration.')}
  try{return await readJson(response)}catch{throw new HttpError(502,'Invalid or oversized response from the local compiler.')}
 }
 const runtimes=await call('/api/v2/runtimes'),names=selectors[payload.language]
 if(!Array.isArray(runtimes))throw new HttpError(502,'Local compiler returned an invalid runtime list.')
 const runtime=runtimes.find(r=>r&&typeof r.version==='string'&&names.includes(r.language))||runtimes.find(r=>r&&typeof r.version==='string'&&Array.isArray(r.aliases)&&names.some(n=>r.aliases.includes(n)))
 if(!runtime||typeof runtime.language!=='string'||!/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?$/.test(runtime.version))throw new HttpError(503,'Install the '+programLanguages[payload.language].label+' runtime in the local Piston sandbox.')
 const language=names.includes(runtime.language)?runtime.language:names.find(n=>runtime.aliases.includes(n))
 // Piston passes all UTF-8 files to the GCC compile script, which renames them.
 // Preserve headers and auxiliary files by sending their exact bytes as base64;
 // Piston writes them but does not pass them as compiler source arguments.
 const sourceExtension={c:'c',cpp:'cpp',java:'java',python:'py'}[payload.language]
 const files=[...payload.files].sort((a,b)=>Number(b.name===projectEntry(payload.language))-Number(a.name===projectEntry(payload.language))).map(file=>file.name.split('.').at(-1).toLowerCase()===sourceExtension?file:{name:file.name,content:Buffer.from(file.content,'utf8').toString('base64'),encoding:'base64'})
 const javaExtended=payload.language==='java'&&env.PISTON_JAVA_EXTENDED_LIMITS==='1'
 const results=[]
 for(const [i,c] of payload.cases.entries()){
  const response=await call('/api/v2/execute',{language,version:runtime.version,files,stdin:c.stdin,args:[],compile_timeout:10000,compile_cpu_time:8000,run_timeout:javaExtended?12000:5000,run_cpu_time:javaExtended?5000:2000,compile_memory_limit:512*1024*1024,run_memory_limit:payload.language==='java'?512*1024*1024:128*1024*1024})
  if(!response||typeof response!=='object'||!response.run&&!response.compile)throw new HttpError(502,'Local compiler returned no execution result.')
  const compile=response.compile,run=response.run
  const compileStatus=compile?stageStatus(compile):3
  let id=compileStatus===3?stageStatus(run):compileStatus===11?6:compileStatus
  // Java source-file mode reports compilation failures through its run stage.
  const javaCompileError=payload.language==='java'&&!compile&&id===11&&/error: compilation failed\s*$/.test(run?.stderr||'')
  if(javaCompileError)id=6
  if(id===3&&typeof run.stdout!=='string')throw new HttpError(502,'Local compiler returned invalid output.')
  if(id===3&&c.expected!==undefined&&normalized(run.stdout)!==normalized(c.expected))id=4
  const statusLabel=(compile?.status==='OL'||compile?.status==='EL'||run?.status==='OL'||run?.status==='EL')?'Output limit exceeded':statusNames[id]
  const stage=run||compile||{}
  results.push({case:i+1,status:id,label:statusLabel,stdout:limitPlain(run?.stdout),stderr:limitPlain(javaCompileError?'':run?.stderr),compileOutput:limitPlain(javaCompileError?run?.stderr:[compile?.stdout,compile?.stderr].filter(Boolean).join('\n')),message:limitPlain(stage.message),seconds:Number.isFinite(stage.cpu_time)?stage.cpu_time/1000:null,memoryKiB:Number.isFinite(stage.memory)?Math.round(stage.memory/1024):null,exitCode:Number.isInteger(stage.code)?stage.code:null,checked:c.expected!==undefined})
 }
 return {provider:'Piston (local sandbox)',results}
}

