import test from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {executionSchema,executionAvailability,executorConfig,submissionFor,executePrograms} from '../server/studio-execution.mjs'
import {programLanguages,projectError} from '../shared/studio.mjs'
import {programStarter,samples} from '../src/studio/program-samples.js'
const env={JUDGE0_URL:'https://compiler.example.invalid',JUDGE0_RAPIDAPI_KEY:'fixture-test-key'}
const config=executorConfig(env),case1={stdin:'7 5\n',expected:'12\n'}
const payload=language=>({language,files:programStarter(language,2).files,cases:[case1]})
const b64=s=>Buffer.from(s).toString('base64')
test('all 48 practice templates validate; web project validation remains intact',()=>{
 for(const l of Object.keys(programLanguages))for(let i=0;i<samples.length;i++){
  const p=programStarter(l,i);assert.equal(projectError(p),'');assert.equal(p.files[0].name,programLanguages[l].entry)
 }
 assert.equal(projectError({title:'Web',files:[{name:'index.html',content:''}]}),'')
 assert.ok(projectError({title:'Bad',files:[{name:'main.py',content:''},{name:'evil.sh',content:''}]}))
})
test('submission uses the four provider IDs, matching source and stdin, no arbitrary settings',()=>{
 for(const l of Object.keys(programLanguages)){
  const p=payload(l),body=submissionFor(p,case1,config)
  assert.equal(body.language_id,config.languageIds[l])
  assert.equal(Buffer.from(body.source_code,'base64').toString(),p.files[0].content)
  assert.equal(Buffer.from(body.stdin,'base64').toString(),case1.stdin)
  assert.equal(body.enable_network,false);assert.equal(body.cpu_time_limit,2);assert.equal(body.wall_time_limit,5)
  assert.equal(body.enable_per_process_and_thread_memory_limit,false)
  assert.equal(body.max_file_size,128);assert.ok(body.memory_limit<=256000)
 }
 assert.equal(executionSchema.safeParse({...payload('python'),compiler_options:'anything'}).success,false)
 assert.equal(executionSchema.safeParse({...payload('python'),files:[{name:'../main.py',content:''}]}).success,false)
 assert.equal(executionSchema.safeParse({...payload('java'),language:'python'}).success,false)
 assert.equal(executionSchema.safeParse({...payload('python'),cases:Array(6).fill(case1)}).success,false)
})
test('multi-file Java ZIP has only approved source and server-owned compile/run scripts',()=>{
 const p={language:'java',files:[{name:'Main.java',content:'class Main {}'},{name:'Helper.java',content:'class Helper {}'}],cases:[{stdin:''}]}
 const body=submissionFor(p,p.cases[0],config),zip=unzipSync(Buffer.from(body.additional_files,'base64'))
 assert.equal(body.language_id,89);assert.equal(body.source_code,undefined)
 assert.deepEqual(Object.keys(zip).sort(),['Helper.java','Main.java','compile','run'])
 assert.match(strFromU8(zip.compile),/javac -encoding UTF-8 Main.java Helper.java/)
 assert.match(strFromU8(zip.run),/java .* Main/)
})
test('explicit unconfigured/invalid config; no fallback compiler',async()=>{
 assert.equal(executionAvailability({}).configured,false)
 assert.equal(executionAvailability({JUDGE0_URL:'http://public.example'}).configured,false)
 await assert.rejects(executePrograms(payload('python'),{env:{},request:()=>{throw Error('must not call')}}),e=>e.status===503)
})
test('provider contract: submits, polls, returns exact real response fields (test fixture only)',async()=>{
 const p={...payload('c'),cases:[case1,{stdin:'2 8\n'}]},requests=[];let polls=0,submissions=0
 const request=async(url,options)=>{
  requests.push({url,options})
  if(options.method==='POST'){submissions++;return Response.json({token:'test-'+submissions})}
  polls++
  if(polls%2===1)return Response.json({status:{id:2}})
  return Response.json(submissions===1?{status:{id:3},stdout:b64('12\n'),time:'0.01',memory:1000,exit_code:0}:{status:{id:6},compile_output:b64('compiler diagnostic')})
 }
 const result=await executePrograms(p,{env,request,delay:async()=>{}})
 assert.equal(submissions,2);assert.equal(polls,4)
 assert.equal(result.results[0].stdout,'12\n');assert.equal(result.results[0].checked,true)
 assert.equal(result.results[1].compileOutput,'compiler diagnostic');assert.equal(result.results[1].status,6)
 assert.equal(requests[0].options.headers['X-RapidAPI-Key'],'fixture-test-key');assert.equal(requests[0].options.redirect,'error')
 assert.equal(JSON.parse(requests[0].options.body).expected_output,b64(case1.expected))
 assert.equal(JSON.parse(requests[3].options.body).expected_output,undefined)
})
test('service auth, network, quota, malformed token, oversized data errors are not invented outputs',async()=>{
 for(const [status,want] of [[401,502],[403,502],[429,429],[422,502]]){
  await assert.rejects(executePrograms(payload('python'),{env,request:async()=>new Response('',{status}),delay:async()=>{}}),e=>e.status===want)
 }
 await assert.rejects(executePrograms(payload('python'),{env,request:async()=>{throw Error('offline')}}),e=>e.status===502)
 await assert.rejects(executePrograms(payload('python'),{env,request:async()=>Response.json({token:'../../admin'})}),e=>e.status===502)
 await assert.rejects(executePrograms(payload('python'),{env,request:async()=>Response.json({token:'x'.repeat(400000)})}),e=>e.status===502)
})

test('free local Piston adapter discovers approved runtimes, sorts entry and sets CPU/memory limits',async()=>{
 const local={STUDIO_EXECUTOR:'piston',PISTON_URL:'http://127.0.0.1:2000'},calls=[]
 assert.equal(executionAvailability(local).configured,true)
 assert.equal(executionAvailability({PISTON_URL:'https://emkc.org'}).configured,false)
 const request=async(url,options)=>{
  if(url.endsWith('/runtimes'))return Response.json([{language:'c',version:'10.2.0',aliases:['gcc']},{language:'c++',version:'10.2.0',aliases:['cpp']},{language:'java',version:'15.0.2',aliases:[]},{language:'python',version:'3.10.0',aliases:['python3']}])
  const body=JSON.parse(options.body);calls.push(body)
  return Response.json({run:{stdout:'12\n',stderr:'',code:0,cpu_time:8,memory:1024000,status:null}})
 }
 for(const l of Object.keys(programLanguages)){
  const p=payload(l);p.files.unshift({name:'notes.txt',content:'student notes'})
  const {results}=await executePrograms(p,{env:local,request})
  assert.equal(results[0].status,3);assert.equal(results[0].stdout,'12\n')
  const body=calls.at(-1);assert.equal(body.files[0].name,programLanguages[l].entry);assert.equal(body.files[1].encoding,'base64');assert.equal(Buffer.from(body.files[1].content,'base64').toString(),'student notes');assert.equal(body.stdin,case1.stdin);assert.equal(body.run_cpu_time,2000);assert.equal(body.run_timeout,5000);assert.ok(body.run_memory_limit>0)
 }
 assert.deepEqual(calls.map(c=>c.language),['c','c++','java','python'])
})
test('Piston reports actual failure/wrong-answer statuses and absent runtimes',async()=>{
 const local={PISTON_URL:'http://127.0.0.1:2000'},p=payload('python')
 const fixture=record=>async url=>Response.json(url.endsWith('/runtimes')?[{language:'python',version:'3.10.0'}]:record)
 for(const [record,status] of [[{run:{stdout:'wrong\n',code:0}},4],[{compile:{code:1,stderr:'syntax error',status:'RE'}},6],[{run:{status:'TO',code:null}},5],[{run:{status:'OL',stdout:'huge text',code:null}},14],[{run:{code:1,stderr:'error',status:'RE'}},11]]){
  const {results}=await executePrograms(p,{env:local,request:fixture(record)})
  assert.equal(results[0].status,status)
 }
 await assert.rejects(executePrograms(p,{env:local,request:async()=>Response.json([])}),e=>e.status===503)
})

test('Piston rejects multiple Java source files before submitting and preserves C header bytes',async()=>{
 const env={STUDIO_EXECUTOR:'piston',PISTON_URL:'http://127.0.0.1:2000'}
 const java=payload('java');java.files.push({name:'Helper.java',content:'class Helper {}'})
 await assert.rejects(executePrograms(java,{env,request:async()=>assert.fail('Must not submit unsupported Java project')}),e=>e.status===400&&/one Java source file/.test(e.message))
 const c=payload('c');c.files.push({name:'helper.h',content:'int answer(void);'})
 await executePrograms(c,{env,request:async(url,opts)=>{if(url.endsWith('/runtimes'))return Response.json([{language:'c',version:'10.2.0'}]);const body=JSON.parse(opts.body);const file=body.files.find(f=>f.name==='helper.h');assert.equal(file.encoding,'base64');assert.equal(Buffer.from(file.content,'base64').toString(),'int answer(void);');return Response.json({run:{stdout:'12\n',code:0}})}})
})

test('optional local Java-only bounds accommodate Java source-launcher overhead',async()=>{
 const env={STUDIO_EXECUTOR:'piston',PISTON_URL:'http://127.0.0.1:2000',PISTON_JAVA_EXTENDED_LIMITS:'1'}
 for(const language of ['java','python'])await executePrograms(payload(language),{env,request:async(url,opts)=>{if(url.endsWith('/runtimes'))return Response.json([{language:'java',version:'15.0.2'},{language:'python',version:'3.12.0'}]);const body=JSON.parse(opts.body);assert.equal(body.run_timeout,language==='java'?12000:5000);assert.equal(body.run_cpu_time,language==='java'?5000:2000);return Response.json({run:{stdout:'12\n',code:0}})}})
})
