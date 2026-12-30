import {test} from 'node:test'
import assert from 'node:assert/strict'
import {programmingNote} from '../server/programming-tutor.mjs'
import {studyNote} from '../server/aira.mjs'
import {planActions} from '../src/components/aira-actions.mjs'
import {rememberExchange} from '../shared/tara-conversation.mjs'

test('TARA answers the exact reported Python variable question',()=>{
 const q='What is a Python variable?'
 const a=studyNote(q)
 assert.match(a,/Python variable is a name that refers to a value/)
 assert.match(a,/age = 20/)
 assert.match(a,/output is 20/)
 assert.equal(planActions(q,'student',{voice:true}),null)
})
test('spoken and typed follow-ups preserve topic, and explicit language wins',()=>{
 let history=rememberExchange([],'What is a Python variable?',studyNote('What is a Python variable?'))
 const example=studyNote('Give me an example.',history)
 assert.match(example,/Example in Python/)
 assert.match(example,/age = 20/)
 history=rememberExchange(history,'Give me an example.',example)
 const java=studyNote('What about Java?',history)
 assert.match(java,/Java variable/)
 assert.match(java,/int age = 20;/)
 history=rememberExchange(history,'What about Java?',java)
 assert.match(studyNote('Explain it more simply',history),/In Java, int age = 20/)
 assert.match(studyNote('Another example',history),/int score = 95/)
 assert.match(studyNote('What about C plus plus?',history),/C\+\+ variable/)
  assert.equal(programmingNote('What is the capital of India?',history),null)
 assert.equal(programmingNote('Explain gravity',history),null)
 assert.equal(programmingNote('Give me a list of colleges',history),null)
 assert.equal(programmingNote('What is the output of Python print(2 ** 3)?',history),null)
 assert.match(programmingNote('What is C?'),/C is a general-purpose/)
})
test('the curated tutor covers all four languages and common topics',()=>{
 for(const lang of ['Python','C','C++','Java']){
  for(const topic of ['variable','data type','input','loop','array','string','function','class','pointer','exception','compiler']){
   assert.ok(programmingNote('What is a '+topic+' in '+lang+'?'),lang+' '+topic)
  }
 }
 assert.equal(programmingNote('Fix my Python variable error'),null)
 assert.match(studyNote('What is alt text?'),/written alternative/)
})
