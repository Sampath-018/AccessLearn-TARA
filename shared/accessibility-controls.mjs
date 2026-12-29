import {choices,defaultPreferences,switches} from './preferences.mjs'
export const preferenceValues={...choices,lineSpacing:[1.5,1.65,2,2.2],letterSpacing:[0,0.05,0.12],fontScale:Array.from({length:11},(_,i)=>(10+i)/10)}
export const accessibilityPresets=[
 ['Comfortable reading',{fontScale:1.2,typeface:'serif',tint:'warm',measure:'narrow',lineSpacing:2,wordSpacing:.08,paragraphSpacing:true}],
 ['Low vision',{fontScale:1.5,highContrast:true,largeControls:true,largeCursor:true,boldText:true,underlineLinks:true}],
 ['Quiet focus',{simpleView:true,reducedMotion:true,reduceTransparency:true,pauseDecorations:true,measure:'narrow'}],
 ['Keyboard navigation',{enhancedFocus:true,underlineLinks:true,highlightLinks:true,showShortcuts:true,largeControls:true}]
]
export const booleanPreferences=['darkMode','highContrast','reducedMotion','enhancedFocus','captionsEnabled',...switches]
export function preferenceValue(key,value){
 if(booleanPreferences.includes(key))return typeof value==='boolean'
 return preferenceValues[key]?.includes(value)===true
}
export function stepPreference(key,current,delta){
 const list=preferenceValues[key]
 if(!list||typeof list[0]!=='number')throw new Error('This setting does not have numeric steps.')
 const nearest=list.reduce((best,n,i)=>Math.abs(n-current)<Math.abs(list[best]-current)?i:best,0)
 return list[Math.min(list.length-1,Math.max(0,nearest+delta))]
}
