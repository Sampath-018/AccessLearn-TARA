import { z } from 'zod'
import { zipSync, strToU8 } from 'fflate'
import { projectError, projectLanguage, projectEntry, programLanguages } from '../shared/studio.mjs'
import { setTimeout as sleep } from 'node:timers/promises'
import { HttpError } from './security.mjs'
import {pistonConfig,executePiston} from './studio-piston.mjs'

export const executionSchema=z.object({
 language:z.enum(['c','cpp','java','python']),
 files:z.array(z.object({name:z.string().max(80),content:z.string().max(262144)}).strict()).min(1).max(20),
 cases:z.array(z.object({stdin:z.string().max(12000),expected:z.string().max(12000).optional()}).strict()).min(1).max(5)
}).strict().superRefine((p,ctx)=>{
 const reason=projectError({title:'Execution',files:p.files})
 if(reason||projectLanguage(p.files)!==p.language)ctx.addIssue({code:'custom',message:reason||'Source files must match the selected language.'})
})
const ids={c:50,cpp:54,java:62,python:71}
const maxResult=384*1024, maxText=32768
export function executorConfig(env=process.env){
 if(!env.JUDGE0_URL?.trim())return null
 const url=new URL(env.JUDGE0_URL.trim())
 if(url.username||url.password||url.search||url.hash||!['https:','http:'].includes(url.protocol)||url.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Set JUDGE0_URL to an HTTPS service or local sandbox HTTP endpoint.')
 const languageIds=Object.fromEntries(Object.entries(ids).map(([key,value])=>{
  const n=Number(env['JUDGE0_'+key.toUpperCase()+'_ID']||value)
  if(!Number.isSafeInteger(n)||n<1||n===89)throw Error('Invalid compiler language ID.')
  return [key,n]
 }))
 const headers={'Content-Type':'application/json'}
 if(env.JUDGE0_AUTH_TOKEN)headers['X-Auth-Token']=env.JUDGE0_AUTH_TOKEN
 if(env.JUDGE0_AUTH_USER)headers['X-Auth-User']=env.JUDGE0_AUTH_USER
 if(env.JUDGE0_RAPIDAPI_KEY){headers['X-RapidAPI-Key']=env.JUDGE0_RAPIDAPI_KEY;headers['X-RapidAPI-Host']=url.hostname}
 return {base:url.href.replace(/\/+$/,''),headers,languageIds}
}
function selectedProvider(env){return env.STUDIO_EXECUTOR?.trim().toLowerCase()||(env.PISTON_URL?'piston':'judge0')}
export function executionAvailability(env=process.env){
 try{const provider=selectedProvider(env);if(provider==='piston')return pistonConfig(env)?{configured:true,provider:'Piston (local sandbox)'}:{configured:false,message:'Start a private Piston compiler and set PISTON_URL in the server .env.'};if(provider!=='judge0')throw Error('Unknown compiler');return executorConfig(env)?{configured:true,provider:'Judge0'}:{configured:false,message:'Configure the free local Piston sandbox or a hosted Judge0 endpoint in the server .env.'}}
 catch{return {configured:false,message:'Compiler configuration is invalid. Contact the administrator.'}}
}
const encoded=s=>Buffer.from(s,'utf8').toString('base64')
const scripts={
 c:{compile:'gcc -std=c17 -O0 -Wall *.c -lm -o program',run:'./program'},
 cpp:{compile:'g++ -std=c++17 -O0 -Wall *.cpp -o program',run:'./program'},
 java:{compile:'javac -encoding UTF-8 *.java',run:'java -Xmx64m -XX:ActiveProcessorCount=2 Main'},
 python:{run:'python3 main.py'}
}
export function submissionFor(payload,test,config){
 const {language,files}=payload
 const sourceFiles=files.filter(f=>programLanguages[language].extensions.includes(f.name.split('.').at(-1).toLowerCase()))
 // Scripts originate from the server. Students cannot upload shell scripts or specify command lines.
 const multi=files.length>1
 const body={language_id:multi?89:config.languageIds[language],stdin:encoded(test.stdin),
   ...(test.expected===undefined?{}:{expected_output:encoded(test.expected)}),
   cpu_time_limit:2,cpu_extra_time:0.5,wall_time_limit:5,memory_limit:language==='java'?256000:128000,
   max_file_size:128,max_processes_and_or_threads:60,number_of_runs:1,enable_per_process_and_thread_time_limit:false,enable_per_process_and_thread_memory_limit:false,enable_network:false,redirect_stderr_to_stdout:false}
 if(multi){
  const contents=Object.fromEntries(files.map(f=>[f.name,strToU8(f.content)]))
  const script=scripts[language]
  if(script.compile){const ext=language==='c'?'.c':language==='cpp'?'.cpp':'.java';const names=sourceFiles.filter(f=>f.name.toLowerCase().endsWith(ext)).map(f=>f.name).join(' ');contents.compile=strToU8('#!/bin/bash\nset -e\n'+script.compile.replace(/\*\.(?:cpp|c|java)/,()=>names)+'\n')}
  contents.run=strToU8('#!/bin/bash\nset -e\n'+script.run+'\n')
  body.additional_files=Buffer.from(zipSync(contents)).toString('base64')
 }else body.source_code=encoded(sourceFiles.find(f=>f.name===projectEntry(language)).content)
 return body
}
async function readJson(res){
 // Limit the total streamed JSON as well as the displayed result.
 if(!res.body)return {}
 if(Number(res.headers.get('content-length'))>maxResult)throw Error('Compiler response exceeded the output limit.')
 const reader=res.body.getReader();let total=0;const chunks=[]
 try{
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length
   if(total>maxResult)throw Error('Compiler response exceeded the output limit.')
   chunks.push(Buffer.from(value))
  }
 }finally{await reader.cancel().catch(()=>{})}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}
const statusNames={3:'Completed',4:'Wrong answer',5:'Time limit exceeded',6:'Compilation error',7:'Runtime error',8:'Runtime error',9:'Runtime error',10:'Runtime error',11:'Runtime error',12:'Runtime error',13:'Compiler service error',14:'Execution error'}
function decoded(value){
 if(typeof value!=='string')return ''
 const text=Buffer.from(value,'base64').toString('utf8')
 return text.length>maxText?text.slice(0,maxText)+'\n[Output truncated]':text
}
export async function executePrograms(raw,{env=process.env,request=fetch,signal,delay=sleep}={}){
 const payload=executionSchema.parse(raw)
 if(selectedProvider(env)==='piston')return executePiston(payload,{env,request,signal,readJson})
 if(selectedProvider(env)!=='judge0')throw new HttpError(503,'Unknown compiler provider. Contact the administrator.')
 let config
 try{config=executorConfig(env)}catch{throw new HttpError(503,'Judge0 configuration is invalid. Contact the administrator.')}
 if(!config)throw new HttpError(503,'Compiler unavailable. Configure JUDGE0_URL and the provider credentials on the server.')
 const deadline=AbortSignal.timeout(90000),session=signal?AbortSignal.any([deadline,signal]):deadline
 async function call(path,body){
  session.throwIfAborted()
  let res
  try{
   res=await request(config.base+path,{method:body?'POST':'GET',headers:config.headers,body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.any([session,AbortSignal.timeout(12000)])})
  }catch(e){
   if(signal?.aborted)throw e
   throw new HttpError(502,'Cannot reach the compiler service. Check the configured endpoint, network and service availability.')
  }
  if(!res.ok){
   await res.body?.cancel().catch(()=>{})
   const message=res.status===401||res.status===403?'Check the Judge0 authentication credentials.':res.status===429?'Compiler quota reached. Try again later.':res.status===422?'Compiler rejected the submission or resource limits. Ask the administrator to check the Judge0 configuration.':'Compiler service unavailable. Try again later.'
   throw new HttpError(res.status===429?429:502,message)
  }
  try{return await readJson(res)}catch{throw new HttpError(502,'Invalid or oversized response from the compiler service.')}
 }
 const results=[]
 for(const [index,c] of payload.cases.entries()){
  const queued=await call('/submissions?base64_encoded=true&wait=false',submissionFor(payload,c,config))
  if(typeof queued.token!=='string'||! /^[a-zA-Z0-9-]{1,100}$/.test(queued.token))throw new HttpError(502,'Compiler did not accept the submission.')
  const path='/submissions/'+encodeURIComponent(queued.token)+'?base64_encoded=true&fields=stdout,stderr,compile_output,message,time,memory,status,exit_code'
  let result
  for(let attempt=0;attempt<55;attempt++){
   await delay(attempt===0?350:850,undefined,{signal:session})
   result=await call(path)
   if(![1,2].includes(result.status?.id))break
  }
  if(!result||[1,2].includes(result.status?.id))throw new HttpError(504,'The compiler queue did not finish in time. Try again later.')
  const id=result.status?.id
  if(!statusNames[id])throw new HttpError(502,'The compiler returned an unsupported execution status.')
  const cpu=Number(result.time),memory=Number(result.memory)
  results.push({case:index+1,status:id,label:statusNames[id],stdout:decoded(result.stdout),stderr:decoded(result.stderr),compileOutput:decoded(result.compile_output),message:decoded(result.message),seconds:result.time!=null&&Number.isFinite(cpu)?cpu:null,memoryKiB:result.memory!=null&&Number.isFinite(memory)?memory:null,exitCode:Number.isInteger(result.exit_code)?result.exit_code:null,checked:c.expected!==undefined})
 }
 return {provider:'Judge0',results}
}

