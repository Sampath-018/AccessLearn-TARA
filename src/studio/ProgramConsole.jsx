import { useState } from 'react'

export function ProgramConsole({language,cases,setCases,results,running,cancel,availability}) {
 const change=(i,patch)=>setCases(old=>old.map((c,j)=>j===i?{...c,...patch}:c))
 return <section className="program-console" aria-label="Program console">
  <div className="pane-title">Input &amp; output <span className="studio-spacer"/>{running&&<button onClick={cancel}>Cancel run</button>}</div>
  <div className="console-scroll">
   {availability?.configured&&<p className="console-hint">Compiler: {availability.provider}</p>}
   {language==='java'&&availability?.provider?.startsWith('Piston')&&<p className="console-hint">Java: use Main.java. Additional classes can be declared in the same file.</p>}
   {availability?.configured===false&&<p className="compiler-notice" role="status">{availability.message}</p>}
   <p className="console-hint">Enter standard input before running (one value per line, or space separated). Each test runs independently in the compiler sandbox.</p>
   {cases.map((c,i)=><fieldset key={i} className="test-case" disabled={running}>
    <legend>Test case {i+1}</legend>
    <label>Standard input<textarea aria-label={'Standard input '+(i+1)} value={c.stdin} maxLength={12000} rows={3} onChange={e=>change(i,{stdin:e.target.value})}/></label>
    <label className="case-check"><input type="checkbox" checked={c.expected!==undefined} onChange={e=>change(i,{expected:e.target.checked?'':undefined})}/> Compare expected output</label>
    {c.expected!==undefined&&<label>Expected output<textarea aria-label={'Expected output '+(i+1)} rows={2} maxLength={12000} value={c.expected} onChange={e=>change(i,{expected:e.target.value})}/></label>}
    {cases.length>1&&<button onClick={()=>setCases(old=>old.filter((_,j)=>j!==i))}>Remove case {i+1}</button>}
   </fieldset>)}
   <button disabled={running||cases.length>=5} onClick={()=>setCases(old=>[...old,{stdin:''}])}>+ Add test case</button>
   <h2 className="console-heading">Execution results</h2>
   <p role="status" className="execution-indicator">{running?'Compiling and running…':results.length?results.length+' test result(s) from the last submitted program.':'Run your program to see its results.'}</p>
   {results.map((r,i)=><article className="execution-result" key={i} aria-label={'Result '+(i+1)}>
    <h3>Test {i+1} · {r.checked&&r.status===3?'Passed':r.label}</h3>
    <p>{r.seconds!=null?'CPU: '+r.seconds+' s · ':''}{r.memoryKiB!=null?'Memory: '+r.memoryKiB+' KiB · ':''}{r.exitCode!=null?'Exit: '+r.exitCode:''}</p>
    <h4>Standard output</h4><pre tabIndex={0}>{r.stdout||'(no output)'}</pre>
    {r.compileOutput&&<><h4>Compiler diagnostics</h4><pre tabIndex={0}>{r.compileOutput}</pre></>}
    {r.stderr&&<><h4>Runtime diagnostics</h4><pre tabIndex={0}>{r.stderr}</pre></>}
    {r.message&&<><h4>Service message</h4><pre tabIndex={0}>{r.message}</pre></>}
   </article>)}
  </div>
 </section>
}
