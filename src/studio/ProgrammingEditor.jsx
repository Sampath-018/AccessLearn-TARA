import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { openSearchPanel } from '@codemirror/search'
import { Editor } from './Editor'
const mobile=()=>matchMedia('(pointer: coarse)').matches
const modes={c:'cpp',h:'cpp',cpp:'cpp',hpp:'cpp',java:'java',py:'python'}
export default function ProgrammingEditor({file,api,history,onChange,onCursor,theme,fontSize}) {
 const [engine,setEngine]=useState(null),[ready,setReady]=useState(false)
 const host=useRef(null),fallback=useRef(null),input=useRef(null),current=useRef(),[search,setSearch]=useState(false),[term,setTerm]=useState(''),[replacement,setReplacement]=useState('')
 current.current={file,onChange,onCursor}
 useEffect(()=>{let live=true;if(!mobile())import('@studio-monaco').then(m=>{if(live)setEngine(m.monaco)}).catch(()=>{}).finally(()=>{if(live)setReady(true)});else setReady(true);return()=>{live=false}},[])
 useLayoutEffect(()=>{
  if(!engine)return
  const model=engine.editor.createModel(current.current.file.content,modes[file.name.split('.').pop().toLowerCase()]||'plaintext')
  const view=engine.editor.create(host.current,{model,theme,fontSize,automaticLayout:true,accessibilitySupport:'auto',ariaLabel:'Edit '+file.name,tabSize:4,insertSpaces:true,minimap:{enabled:false},wordWrap:'on',scrollBeyondLastLine:false,autoIndent:'full',quickSuggestions:true,bracketPairColorization:{enabled:true}})
  const listeners=[view.onDidChangeModelContent(()=>current.current.onChange(file.name,model.getValue())),view.onDidChangeCursorPosition(e=>current.current.onCursor('Ln '+e.position.lineNumber+', Col '+e.position.column))]
  api.current={find:()=>view.getAction('actions.find')?.run(),format:async()=>{const action=view.getAction('editor.action.formatDocument');if(action?.isSupported()){await action.run();return true}return false}}
  return()=>{listeners.forEach(l=>l.dispose());view.dispose();model.dispose();api.current=null}
 },[engine,file.name,theme,fontSize,api])
 useLayoutEffect(()=>{
  if(engine)return
  api.current={find:()=>mobile()?setSearch(true):fallback.current&&openSearchPanel(fallback.current),format:()=>false}
  return()=>{api.current=null}
 },[engine,api,file.name,ready])
 if(engine)return <div className="monaco-host" ref={host}/>
 if(mobile())return <div className="mobile-source">{search&&<div className="mobile-source-search"><label>Find<input value={term} onChange={e=>setTerm(e.target.value)}/></label><label>Replace with<input value={replacement} onChange={e=>setReplacement(e.target.value)}/></label><button onClick={()=>{if(!term)return;const n=file.content.indexOf(term,input.current.selectionEnd);const pos=n<0?file.content.indexOf(term):n;if(pos>=0){input.current.focus();input.current.setSelectionRange(pos,pos+term.length)}}}>Find next</button><button onClick={()=>{if(term)onChange(file.name,file.content.replaceAll(term,replacement))}}>Replace all</button><button onClick={()=>setSearch(false)}>Close search</button></div>}<textarea ref={input} aria-label={'Edit '+file.name} value={file.content} onChange={e=>onChange(file.name,e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" style={{fontSize,background:theme==='vs'?'#fff':undefined,color:theme==='vs'?'#152136':undefined}}/></div>
 return <><div className="editor-engine-note">{ready?'CodeMirror editor · Monaco available after package installation':'Loading editor…'}</div><Editor key={theme} file={file} api={fallback} history={history} onChange={onChange} onCursor={onCursor} theme={theme} fontSize={fontSize}/></>
}
