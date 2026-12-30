import {test} from 'node:test'
import assert from 'node:assert/strict'
import {planActions,createActionController} from '../src/components/aira-actions.mjs'
import {defaultPreferences} from '../shared/preferences.mjs'
import {preferenceValue,booleanPreferences,preferenceValues} from '../shared/accessibility-controls.mjs'
const plan=(s,role='student')=>planActions(s,role,{voice:true})
function fixture(){
 let prefs={...defaultPreferences},route='/';const calls=[]
 const controller=createActionController({
  preferences:()=>prefs,setPreferences:p=>{prefs={...p}},
  navigate:async path=>{route=path;calls.push(path)},
  savePreferences:async()=>calls.push('saved'),loadPreferences:async()=>({...defaultPreferences,fontScale:1.5}),
  perform:async a=>{calls.push(a);return 'Verified control.'}
 })
 return {controller,calls,get preferences(){return prefs},get route(){return route}}
}
test('compound accessibility and navigation command executes in order and verifies preferences',async()=>{
 const f=fixture()
 const p=plan('AIRA, open accessibility settings, increase the font size, enable high contrast mode and take me back to my courses.')
 assert.equal(p.actions.length,4)
 const r=await f.controller.execute(p)
 assert.equal(r.ok,true,r.message)
 assert.equal(f.preferences.fontScale,1.1);assert.equal(f.preferences.highContrast,true)
 assert.deepEqual(f.calls,['/student/accessibility','/student/courses'])
 assert.equal(f.route,'/student/courses')
})
test('natural language, two steps, limits and undo use actual preference values',async()=>{
 const f=fixture()
 assert.ok((await f.controller.execute(plan('Increase the font size twice'))).ok)
 assert.equal(f.preferences.fontScale,1.2)
 await f.controller.execute(plan('Can you make everything bigger?'))
 assert.equal(f.preferences.fontScale,1.3)
 await f.controller.execute(plan('Increase font size 10 times'))
 assert.equal(f.preferences.fontScale,2)
 await f.controller.execute(plan('Undo last change'))
 assert.equal(f.preferences.fontScale,1.3)
 await f.controller.execute(plan('Decrease font size twice'))
 assert.equal(f.preferences.fontScale,1.1)
 await f.controller.execute(plan('Enable dark mode'))
 await f.controller.execute(plan('Enable light mode'))
 assert.equal(f.preferences.darkMode,false)
 await f.controller.execute(plan('Increase spacing'))
 assert.equal(f.preferences.lineSpacing,2)
})
test('all boolean and enumerated supported accessibility settings have valid values',()=>{
 for(const k of booleanPreferences){assert.equal(preferenceValue(k,true),true);assert.equal(preferenceValue(k,'true'),false)}
 for(const [k,values] of Object.entries(preferenceValues))for(const v of values)assert.equal(preferenceValue(k,v),true)
 assert.equal(preferenceValue('fontScale',3),false)
})
test('reset and other sensitive actions cannot execute until confirmed; undo works',async()=>{
 const f=fixture();await f.controller.execute(plan('Enable high contrast'))
 const p=plan('Reset accessibility settings')
 assert.equal(p.confirm,true)
 assert.equal((await f.controller.execute(p)).confirmation,true)
 assert.equal(f.preferences.highContrast,true)
 await f.controller.execute(p,{confirmed:true})
 assert.equal(f.preferences.highContrast,false)
 await f.controller.execute(plan('Undo last change'))
 assert.equal(f.preferences.highContrast,true)
 for(const q of ['Enroll me in this course','Sign out','Save preferences','Apply low vision preset','This screen is difficult to see'])assert.equal(plan(q).confirm,true,q)
})
test('unsupported and instructional text never executes a partial plan',async()=>{
 assert.equal(plan('How do I enable dark mode?'),null)
 assert.equal(plan('Explain recursion'),null)
 assert.equal(plan("Don't enable high contrast"),null)
 assert.ok(plan('Enable high contrast and delete this course').error)
 assert.ok(plan('Open profile','guest').error||plan('Open profile',null).error)
 assert.ok(plan('Open my enrolled courses','admin').error)
 assert.equal(plan('Open accessibility settings','admin').actions[0].path,'/accessibility')
 assert.equal(plan('Open performance research','admin').actions[0].path,'/admin/performance')
})
test('control failures never report successful state changes',async()=>{
 const c=createActionController({preferences:()=>({...defaultPreferences}),setPreferences:()=>{},navigate:async()=>{throw Error('Route unavailable.')},perform:async()=>{throw Error('Missing control.')}})
 const failed=await c.execute(plan('Enable high contrast'))
 assert.equal(failed.ok,false);assert.match(failed.message,/not be verified/)
 assert.equal((await c.execute(plan('Open Courses'))).ok,false)
})
test('search, filters, dropdown choices and screen-reader helpers are approved; quiz actions are blocked',async()=>{
 const f=fixture()
 const q=plan('Search courses for React and show beginner courses and sort courses alphabetically')
 assert.equal(q.actions.length,3)
 await f.controller.execute(q)
 assert.deepEqual(f.calls.map(x=>x.id),['catalogue.query','catalogue.level','catalogue.sort'])
  assert.match(plan('Select option B for question 2').error,/assessment/i)
 assert.match(plan('Submit quiz').error,/assessment/i)
 await f.controller.execute(plan('Turn on screen reader support'))
 assert.equal(f.preferences.enhancedFocus,true);assert.equal(f.preferences.showShortcuts,true);assert.equal(f.preferences.captionsEnabled,true)
})

test('transcript punctuation, natural variants and app-specific phrasing execute locally',async()=>{
 const f=fixture()
 for(const command of ['Hey, AIRA, open Accessibility Settings','A.I.R.A., increase my font size a bit','Turn high-contrast mode on','Can you increase text spacing in AccessLearn?']){
  // The spoken wake phrase may include the comma after "hey".
  const action=plan(command)
  assert.ok(action?.actions,command)
  assert.equal((await f.controller.execute(action)).ok,true,command)
 }
 assert.equal(f.route,'/student/accessibility')
 assert.equal(f.preferences.fontScale,1.1);assert.equal(f.preferences.highContrast,true);assert.equal(f.preferences.lineSpacing,2)
 assert.ok(plan('Enable high contrast settings on Windows').error)
 assert.equal(plan('How can I change text spacing?'),null)
 assert.equal(plan('What is dark mode?'),null)
})
test('visual verification is required before reporting a successful application action',async()=>{
 let preferences={...defaultPreferences}
 const controller=createActionController({preferences:()=>preferences,setPreferences:p=>preferences=p,verifyPreferences:async()=>{throw Error('Visual change not verified.')}})
 const r=await controller.execute(plan('Increase font size'))
 assert.equal(r.ok,false);assert.match(r.message,/not verified/)
})

test('conversational navigation keeps local route mapping',()=>{assert.equal(plan('Can you help me find my courses?').actions[0].path,'/student/courses');assert.equal(plan('Can you take me to accessibility settings?').actions[0].path,'/student/accessibility');assert.equal(plan('Can you increase the text size?').actions[0].key,'fontScale')})
