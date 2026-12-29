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
const java=await executePrograms({language:'java',files:[{name:'Main.java',content:'public class Main { public static void main(String[] args) { System.out.println(Helper.answer()); } }'},{name:'Helper.java',content:'public class Helper { public static int answer() { return 42; } }'}],cases:[{stdin:'',expected:'42\n'}]})
assert.equal(java.results[0].status,3,java.results[0].compileOutput+' '+java.results[0].stderr);assert.equal(java.results[0].stdout.trim(),'42');console.log('PASS actual multi-file Java execution')

