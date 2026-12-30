// Run locally from the Desktop project. dotenv loads the existing configuration
// into this process only. Never prints any key, cookie, raw provider error or answer.
import 'dotenv/config'
import {generate,provider} from '../server/aira.mjs'
process.env.TARA_PROVIDER='gemini'
if(provider()!=='Gemini'){
 console.log('Gemini is not configured in this process. Keep your key private; check the local GEMINI_API_KEY setting.')
 process.exitCode=1
}else{
 const checks=[
  ['Python variable definition','What is a Python variable? Define it in one sentence and include a simple assignment.',a=>/\b(?:name|identifier|reference|label)\b/i.test(a)&&/\b(?:value|object)\b/i.test(a)&&/\w+\s*=\s*\d+/.test(a)],
  ['Python follow-up','Give another example using the variable score with value 95.',a=>/\bscore\s*=\s*95\b/i.test(a)],
  ['Java follow-up','Now declare the same variable in Java. Show the declaration with its type and the same value.',a=>/\bint\s+score\s*=\s*95\s*;/i.test(a)],
  ['Python exponent output','What is the output of Python print(2 ** 3)? Reply only with the output number.',a=>exact(a,'8')],
  ['General knowledge','What is the capital of India? Reply only with the city name.',a=>exact(a,'New Delhi')],
  ['Arithmetic','What is 7 multiplied by 9? Reply only with the number.',a=>exact(a,'63')],
  ['C integer division','In C, what is the value of 7 / 2 when both operands are int? Reply only with the number.',a=>exact(a,'3')],
  ['C++ vector size','A std::vector starts with 2 integers. push_back adds one integer. What is its size() now? Reply only with the number.',a=>exact(a,'3')]
 ]
 function exact(a,expected){return a.replace(/`/g,'').replace(/^\s*(?:text|output)\s*\n/i,'').replace(/[.!]+$/,'').trim().toLowerCase()===expected.toLowerCase()}
 const history=[];let passed=0,attempted=0
 for(const [label,question,check] of checks){
  attempted++
  try{
   const answer=await generate('Gemini',question,[],process.env,fetch,history,null,undefined,true)
   const pass=check(answer);if(pass)passed++
   console.log((pass?'PASS':'REVIEW')+' - '+label)
   history.push({question,answer:answer.slice(0,1800)})
  }catch(e){
   console.log('FAIL - '+label+' (provider unavailable or request failed; no raw response printed)')
   // Avoid burning quota or repeating an authentication/connection problem.
   break
  }
 }
 console.log('Gemini accuracy smoke test: '+passed+'/'+checks.length+' passed; '+attempted+' attempted.')
 console.log('This checks representative questions only, not every possible answer or microphone playback.')
 if(passed!==checks.length)process.exitCode=1
}
