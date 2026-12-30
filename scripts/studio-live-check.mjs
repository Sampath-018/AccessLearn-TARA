// Runs trusted built-in sample source only, using the configured isolated Piston or Judge0 service.
// A hosted service may incur provider charges. Local Piston does not use a paid API.
import 'dotenv/config'
import assert from 'node:assert/strict'
import {executePrograms,executionAvailability} from '../server/studio-execution.mjs'
import {programStarter} from '../src/studio/program-samples.js'
const config=executionAvailability()
if(!config.configured){console.error(config.message);process.exit(1)}
const cases=[{stdin:'7 5\n',expected:'12\n'},{stdin:'2 8\n',expected:'10\n'}]
for(const language of ['c','cpp','java','python']){
 const {results}=await executePrograms({language,files:programStarter(language,2).files,cases})
 for(const [i,r] of results.entries()){assert.equal(r.status,3,language+' '+r.label+' '+r.stderr+' '+r.compileOutput);assert.equal(r.stdout.trim(),cases[i].expected.trim())}
 console.log('PASS '+language+' real compilation/execution and two input cases')
}
const compile=await executePrograms({language:'c',files:[{name:'main.c',content:'int main( { }'}],cases:[{stdin:''}]})
assert.equal(compile.results[0].status,6);assert.ok(compile.results[0].compileOutput);console.log('PASS actual compile error')
const runtime=await executePrograms({language:'python',files:[{name:'main.py',content:'raise RuntimeError("AccessLearn check")'}],cases:[{stdin:''}]})
assert.notEqual(runtime.results[0].status,3);assert.match(runtime.results[0].stderr,/AccessLearn check/);console.log('PASS actual runtime error')
const javaMulti={language:'java',files:[{name:'Main.java',content:'public class Main { public static void main(String[] args) { System.out.println(Helper.answer()); } }'},{name:'Helper.java',content:'public class Helper { public static int answer() { return 42; } }'}],cases:[{stdin:'',expected:'42\n'}]}
if(config.provider.startsWith('Piston')){
 await assert.rejects(executePrograms(javaMulti),e=>e.status===400&&/one Java source file/.test(e.message));console.log('PASS clear local Java multi-source validation')
 const java=await executePrograms({language:'java',files:[{name:'Main.java',content:'public class Main { public static void main(String[] args) { System.out.println(Helper.answer()); } } class Helper { static int answer() { return 42; } }'}],cases:javaMulti.cases})
 assert.equal(java.results[0].status,3,java.results[0].compileOutput+' '+java.results[0].stderr);assert.equal(java.results[0].stdout.trim(),'42');console.log('PASS actual Java helper class in Main.java')
 const multiC=await executePrograms({language:'c',files:[{name:'main.c',content:'#include <stdio.h>\n#include "helper.h"\nint main(void) { printf("%d\\n", answer()); return 0; }'},{name:'helper.c',content:'#include "helper.h"\nint answer(void){return 42;}'},{name:'helper.h',content:'int answer(void);'}],cases:javaMulti.cases})
 assert.equal(multiC.results[0].status,3,multiC.results[0].compileOutput+' '+multiC.results[0].stderr);assert.equal(multiC.results[0].stdout.trim(),'42');console.log('PASS actual C multi-source and header execution')
}else{
 const java=await executePrograms(javaMulti);assert.equal(java.results[0].status,3,java.results[0].compileOutput+' '+java.results[0].stderr);assert.equal(java.results[0].stdout.trim(),'42');console.log('PASS actual multi-file Java execution')
}

