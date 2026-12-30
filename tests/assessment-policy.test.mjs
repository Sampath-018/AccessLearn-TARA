import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isAssessmentPath} from '../shared/assessment-policy.mjs'
import {containsCredential,assertSafeCloudText} from '../shared/tara-privacy.mjs'
import {planActions} from '../src/components/aira-actions.mjs'
test('assistant is unavailable throughout student quiz and test routes',()=>{
 for(const p of ['/student/quizzes','/student/quizzes/','/student/quizzes/123','/STUDENT/QUIZZES/123','/student/tests','/student/exams/123','/student/%71uizzes/123'])assert.equal(isAssessmentPath(p),true,p)
 for(const p of ['/','/courses','/student/lessons/123','/student/results/123','/student/quizzes-notes','/admin/quizzes','/studio','/student/accessibility'])assert.equal(isAssessmentPath(p),false,p)
})
test('assistant cannot answer or submit a quiz through its action planner',()=>{
 assert.match(planActions('Select option B for question 2','student').error,/assessment/i)
 assert.match(planActions('Submit quiz','student').error,/assessment/i)
 assert.match(planActions('Open module quiz and select option A for question 1','student').error,/assessment/i)
 assert.equal(planActions('Open module quiz','student').actions[0].type,'openQuiz')
})
test('obvious credential-shaped values are blocked while normal programming questions remain valid',()=>{
 const synthetic='AIza'+'X'.repeat(35)
 assert.equal(containsCredential('Explain a Python variable'),false)
 assert.equal(containsCredential('API key security best practices'),false)
 assert.equal(containsCredential('int score = 95;'),false)
 assert.equal(containsCredential('token reference',synthetic),true)
 assert.equal(containsCredential('GEMINI_API_KEY='+synthetic),true)
 assert.throws(()=>assertSafeCloudText(synthetic),/Sensitive content blocked/)
})
