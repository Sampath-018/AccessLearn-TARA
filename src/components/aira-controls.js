import {useLayoutEffect,useRef} from 'react'
import {useLocation} from 'react-router-dom'
const controls=new Map()
export async function waitForAira(predicate,signal,timeout=4000){
 const end=Date.now()+timeout
 while(Date.now()<end){
  signal?.throwIfAborted()
  const result=predicate()
  if(result)return result
  await new Promise(r=>setTimeout(r,25))
 }
 throw new Error('The requested page or control did not become available.')
}
export function useAiraControl(id,handler,metadata){
 const latest=useRef(handler),meta=useRef(metadata),location=useLocation()
 useLayoutEffect(()=>{latest.current=handler;meta.current=metadata})
 useLayoutEffect(()=>{
  const entry={path:location.pathname,metadata:()=>meta.current,run:(value,signal)=>latest.current(value,signal)}
  controls.set(id,entry)
  return ()=>{if(controls.get(id)===entry)controls.delete(id)}
 },[id,location.pathname])
}
export function useAiraValue(id,value,setValue,label,metadata){
 const actual=useRef(value)
 useLayoutEffect(()=>{actual.current=value})
 useAiraControl(id,async(next,signal)=>{
  signal?.throwIfAborted()
  if(metadata?.options&&!metadata.options.some(o=>o.value===next))throw Error("Unsupported option.")
  if(metadata?.validate&&!metadata.validate(next))throw Error("Invalid field value.")
  setValue(next)
  await waitForAira(()=>Object.is(actual.current,next),signal)
  return label+' '+(typeof next==='boolean'?(next?'opened.':'closed.'):next?'set to '+next+'.':'cleared.')
 },{label,kind:typeof value==="boolean"?"toggle":undefined, ...metadata, value:()=>actual.current})
}
export function listControls(path){return [...controls].filter(([,c])=>c.path===path&&c.metadata()?.label).map(([id,c])=>({id,...c.metadata()}))}
export async function performControl(id,value,path,signal){
 const control=await waitForAira(()=>{const entry=controls.get(id);return entry?.path===path?entry:null},signal)
 signal?.throwIfAborted()
 return control.run(value,signal)
}
