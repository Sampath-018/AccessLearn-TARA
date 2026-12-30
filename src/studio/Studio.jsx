import {useAiraValue} from '../components/aira-controls'
import BrandMark from '../components/BrandMark'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { openSearchPanel } from '@codemirror/search'
import {
  ArrowLeft,
  ChevronRight,
  Code2,
  Columns2,
  Download,
  Upload,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderPlus,
  HelpCircle,
  Monitor,
  PanelLeft,
  Pencil,
  Play,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { projectError, projectLanguage, projectEntry, programLanguages } from '../../shared/studio.mjs'
import { templates, starter } from './starters'
import { projects, download } from './projects'
import Preview from './Preview'
import { Editor } from './Editor'
import ProgrammingEditor from './ProgrammingEditor'
import {ProgramConsole} from './ProgramConsole'
import {programStarter,samples} from './program-samples'
import {api as request} from '../services/api'
import {useSelector} from 'react-redux'
import '@fontsource/jetbrains-mono/latin-400.css'
import './studio.css'

const webEntry = 'index.html'
function requestedProgram(){
 const q=new URLSearchParams(window.location.search),language=q.get('language'),index=Number(q.get('sample')||0)
 if(language==='web')return {language,index:0}
 if(!Object.hasOwn(programLanguages,language))return null
 return {language,index:Number.isInteger(index)&&index>=0&&index<samples.length?index:0}
}
function sampleCases(index){const sample=samples[index];return [{stdin:sample.stdin,...(sample.expected===undefined?{}:{expected:sample.expected})}]}
function FileIcon({ name }) {
  const ext = name.split('.').pop().toLowerCase()
  return (
    <span aria-hidden="true" className={'ext ext-' + ext}>
      {{ html: '<>', js: 'JS', css: '#', json: '{}', md: 'M' }[ext] || <FileText size={14} />}
    </span>
  )
}
function Action({ icon: Icon, label, ...props }) {
  return (
    <button title={label} aria-label={label} {...props}>
      <Icon size={16} />
    </button>
  )
}
function Dialog({ type, close, create }) {
  const dialog = useRef(null)
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  return (
    <dialog ref={dialog} onClose={close} aria-labelledby="dialog-title" className="studio-dialog">
      <div className="studio-row">
        <h2 id="dialog-title">{type === 'new' ? 'Start a project' : 'Studio guide'}</h2>
        <span className="studio-spacer" />
        <Action icon={X} label="Close dialog" onClick={() => dialog.current.close()} />
      </div>
      {type === 'new' ? (
        [...Object.entries(programLanguages).map(([key,meta])=>['program:'+key,[meta.label+' program']]), ...Object.entries(templates)].map(([key, [title]]) => (
          <button className="template-option" key={key} onClick={() => create(key)}>
            <Code2 size={19} />
            <span>
              {key === 'blank' ? 'Blank web page' : title}
              <small>
                {
                  {
                    counter: 'Learn events and live announcements.',
                    quiz: 'Give feedback for each answer.',
                    blank: 'Start with HTML, CSS and JavaScript.',
                  }[key]
                }
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))
      ) : (
        <>
          <p>
            <strong>Start in index.html.</strong> Link stylesheets and classic scripts by filename, for
            example <code>&lt;script src="app.js"&gt;&lt;/script&gt;</code>. Update these links if you
            rename a file.
          </p>
          <p>
            <strong>Run</strong> refreshes the local page and console. Only run code you trust. Network
            resources, modules, server programs and terminal commands are outside this preview. Stop ends
            the current preview.
          </p>
          <p><strong>Programming:</strong> Select C, C++, Java or Python. Provide input before Run. A private Piston or Judge0 sandbox must be configured by the administrator. Programs use the entry file main.c, main.cpp, Main.java or main.py. The local Java runtime supports one Java source file; place additional classes inside Main.java. Other languages can include supporting files. Use the Source button for individual files, ZIP for all files. Ask TARA to explain the selected source and diagnostics.</p>
          <p>
            <strong>Save</strong> stores your files in this account or in this browser for guests. Guests
            using the same browser profile share local files. Saved projects open without running their
            code.
          </p>
          <p>
            Use the upload button to select local source files together, including index.html. Imported
            code waits for you to press Run. Use up to 20 files and 256 KiB per project. HTML, CSS, JS,
            JSON, Markdown and plain text are editable. Download your ZIP and open Project.code-workspace
            in VS Code to work locally.
          </p>
          <p>
            Ctrl or ⌘ with <kbd>S</kbd> saves, <kbd>Enter</kbd> runs and <kbd>F</kbd> searches the open
            editor. Tab moves out of the editor.
          </p>
        </>
      )}
    </dialog>
  )
}

export default function Studio({ user }) {
  const [requested] = useState(requestedProgram)
  const [project, setProject] = useState(() => requested?.language==='web'?starter():programStarter(requested?.language||'c',requested?.index||0)),
    [saved, setSaved] = useState([]),
    [active, setActive] = useState(()=>projectEntry(requested?.language||'c'))
  const [run, setRun] = useState(null),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(true)
  const [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [dialog, setDialog] = useState('')
  const [layout, setLayout] = useState(() => (innerWidth < 860 ? 'editor' : 'split')),
    [sidebar, setSidebar] = useState(() => innerWidth >= 860)
  useAiraValue('studio.layout',layout,setLayout,'Studio layout')
  useAiraValue('studio.explorer',sidebar,setSidebar,'Studio file explorer')
  const [cursor, setCursor] = useState(''),
    [epoch, setEpoch] = useState(0)
  const picker = useRef(null),
    api = useRef(null),
    history = useRef(new Map()),
    sequence = useRef(0),
    edits = useRef(0)
  const language=projectLanguage(project.files)||'web',entry=projectEntry(language),program=language!=='web'
  const preferences=useSelector(s=>s.accessibility)||{}
  const [theme,setTheme]=useState('vs-dark'),[ratio,setRatio]=useState(55),[cases,setCases]=useState(()=>requested?.language==='web'?[{stdin:''}]:sampleCases(requested?.index||0)),[results,setResults]=useState([]),[running,setRunning]=useState(false),[availability,setAvailability]=useState(null)
  const controller=useRef(null),loaded=useRef(project)
  const file = project.files.find((f) => f.name === active)
  useEffect(()=>{let live=true;setAvailability(null);if(user)request('/studio/execute/status').then(a=>{if(live)setAvailability(a)}).catch(e=>{if(live)setAvailability({configured:false,message:e.message})});else setAvailability({configured:false,message:'Sign in to compile and run programs. You can still edit and save locally.'});return()=>{live=false}},[user?.id])
  useEffect(()=>()=>controller.current?.abort(),[])
  function cancel(){controller.current?.abort();controller.current=null;setRunning(false);setMessage('Execution cancelled locally.')}
  async function runProgram(p){if(controller.current)return;if(!user){setError('Sign in to compile and execute programs.');return}if(availability?.configured===false){setError(availability.message);return}const reason=projectError(p);if(reason){setError(reason);return}setError('');setResults([]);setRunning(true);if(layout==='editor')setLayout(innerWidth<860?'preview':'split');if(innerWidth<860)setSidebar(false);const c=new AbortController();controller.current=c;try{const result=await request('/studio/execute',{method:'POST',body:{language:projectLanguage(p.files),files:p.files,cases},signal:c.signal});if(controller.current===c){setResults(Array.isArray(result.results)?result.results:[])}}catch(e){if(controller.current===c&&!c.signal.aborted)setError(e.message)}finally{if(controller.current===c){controller.current=null;setRunning(false)}}}
  function startProgram(lang,index=0){if(busy||!allowSwitch())return;load(programStarter(lang,index));setCases(sampleCases(index));setDirty(true)}
  function resetFile(){if(!confirm('Restore this project to its last loaded or saved version? Unsaved edits will be discarded.'))return;load(loaded.current)}
  function sourceDownload(){const url=URL.createObjectURL(new Blob([file.content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
  function askTara(){window.dispatchEvent(new CustomEvent('accesslearn:studio-question',{detail:{language,filename:file.name,source:file.content.slice(0,12000),diagnostic:results.map(r=>r.compileOutput||r.stderr||r.message||'').join('\n').slice(0,4000)}}))}
  function execute(p = project) {
    if(busy&&p===project&&projectLanguage(p.files)!=='web')return
    if(projectLanguage(p.files)!=='web'){runProgram(p);return}
    setRun({ key: ++sequence.current, files: p.files })
    setMessage('Preview refreshed')
    if (layout === 'editor') setLayout(innerWidth < 860 ? 'preview' : 'split')
    if (innerWidth < 860) setSidebar(false)
  }
  function load(p) {
    if(controller.current)cancel()
    loaded.current=p;setResults([]);setCases([{stdin:''}]);
    history.current = new Map()
    setEpoch((n) => n + 1)
    setActive(projectEntry(projectLanguage(p.files)))
    setProject(p)
    setDirty(false)
    setRun(null)
    setError('')
    setMessage(p.id ? 'Project opened' : 'New project')
    if (layout === 'preview') setLayout('editor')
  }
  useEffect(() => {
    let live = true
    async function init() {
      try {
        const all = await projects.list(user)
        if (!live) return
        setSaved(all)
        // A course's direct language link starts that lesson's sample, not an unrelated saved file.
        if (requested) { if(requested.language==='web'&&innerWidth>=860)execute(project); return }
        if (all.length) {
          const p = await projects.open(user, all[0].id)
          if (live) load(p)
        }
      } catch (e) {
        if (live) setError(e.message)
      } finally {
        if (live) setBusy(false)
      }
    }
    init()
    return () => {
      live = false
    }
  }, [user?.id])
  useEffect(() => {
    if (!dirty) return
    const protect = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [dirty])
  useEffect(() => {
    function shortcuts(e) {
      if (dialog || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        execute()
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  })
  function edit(update) {
    edits.current++
    setProject((old) => ({ ...old, ...(typeof update === 'function' ? update(old) : update) }))
    setDirty(true)
    setError('')
    setMessage('')
  }
  function changeContent(name, content) {
    edit((old) => ({ files: old.files.map((f) => (f.name === name ? { name, content } : f)) }))
  }
  function choose(name) {
    setActive(name)
    if (layout === 'preview') setLayout('editor')
    if (innerWidth < 860) setSidebar(false)
  }
  function allowSwitch() {
    return !dirty || confirm('Discard the unsaved edits in this project?')
  }
  async function openProject(id) {
    if (!id || busy || !allowSwitch()) return
    setBusy(true)
    try {
      load(await projects.open(user, id))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    if (busy) return
    const reason = projectError(project)
    if (reason) {
      setError(reason)
      return
    }
    const version = edits.current
    setBusy(true)
    setError('')
    try {
      const record = await projects.write(user, { ...project, title: project.title.trim() })
      setProject((old) => ({
        ...old,
        id: record.id,
        revision: record.revision,
        ...(edits.current === version ? { title: record.title } : {}),
      }))
      setSaved((prev) => [record, ...prev.filter((x) => x.id !== record.id)])
      if (edits.current === version) {
        loaded.current={...project,...record};setDirty(false)
        setMessage(user ? 'Saved to your account' : 'Saved in this browser')
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (
      busy ||
      !project.id ||
      !confirm(
        'Delete “' +
          project.title +
          '” and all its files, including unsaved edits? This cannot be undone.'
      )
    )
      return
    setBusy(true)
    try {
      await projects.write(user, project, true)
      setSaved(saved.filter((p) => p.id !== project.id))
      load(starter('blank'))
      setMessage('Project deleted')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function importFiles(event) {
    const sources = Array.from(event.target.files)
    event.target.value = ''
    if (!sources.length) return
    if (sources.length > 20 || sources.reduce((n, f) => n + f.size, 0) > 262144) {
      setError('Choose at most 20 text files with a combined size below 256 KiB.')
      return
    }
    try {
      const files = await Promise.all(
        sources.map(async (source) => ({ name: source.name, content: await source.text() }))
      )
      const incoming = { title: 'Imported project', files }
      const reason = projectError(incoming)
      if (reason) {
        setError(reason)
        return
      }
      if (!allowSwitch()) return
      load(incoming)
      setDirty(true)
      if (innerWidth < 860) setSidebar(false)
    } catch {
      setError('These files could not be read. Check the files and try again.')
    }
  }
  function fileAction(action) {
    const deleting = action === 'delete',
      creating = action === 'create'
    if (!creating && active === entry) return
    const name = deleting
      ? entry
      : prompt(
          creating
            ? 'New filename, including its extension'
            : 'Rename file and update references afterwards',
          creating ? (program?'helper.'+entry.split('.').pop():'notes.md') : active
        )?.trim()
    if (!name || (!creating && !deleting && name === active)) return
    if (deleting && !confirm('Remove ' + active + ' from this project?')) return
    const files = creating
      ? [...project.files, { name, content: '' }]
      : deleting
        ? project.files.filter((f) => f.name !== active)
        : project.files.map((f) => (f.name === active ? { ...f, name } : f))
    const reason = projectError({ title: 'Project', files })
    if (reason) {
      setError(reason)
      return
    }
    for(const key of history.current.keys())if(key.startsWith(name+'::')||key.startsWith(active+'::')&&!creating)history.current.delete(key)
    edit({ files })
    choose(name)
    if (!creating) setMessage('Check references to renamed or removed files.')
  }
  return (
    <div className="studio">
      <header className="studio-bar">
        <a className="studio-back" href={user ? '/' + user.role + '/dashboard' : '/'}>
          <ArrowLeft size={16} aria-hidden="true" />
          <BrandMark />
          <span className="accesslearn-brand-text">AccessLearn</span>
        </a>
        <h1>
          <Code2 /> Code studio
        </h1>
        <span className="studio-spacer" />
        <div className="studio-tools">
          {!user&&program&&<Link className="studio-signin" to="/login" state={{returnTo:'/studio?language='+language+(requested?.language===language?'&sample='+requested.index:'')}} onClick={event=>{if(dirty&&!confirm('Sign in and reopen the language starter? Save your current files locally first if you need them.'))event.preventDefault()}}>Sign in to run</Link>}
          <button className="save" onClick={save} disabled={busy} title="Ctrl+S">
            <Save size={16} />
            Save{dirty ? ' *' : ''}
          </button>
          <button onClick={() => download(project)} title="Download ZIP" aria-label="Download ZIP">
            <Download size={16} />
            ZIP
          </button>
          {program&&<button onClick={sourceDownload}><Download size={16}/>Source</button>}
          {program&&<button onClick={resetFile} disabled={busy}>Reset</button>}
          <button className="run" onClick={() => execute()} disabled={busy||running} title="Ctrl+Enter">
            <Play size={15} fill="currentColor" />
            {running?'Running…':'Run'}
          </button>
          <Action icon={HelpCircle} label="Studio guide" onClick={() => setDialog('guide')} />
        </div>
      </header>
      <div className="studio-subbar">
        <select aria-label="Programming language" value={language} disabled={busy||running} onChange={e=>{if(e.target.value==='web'){if(allowSwitch())load(starter('blank'))}else startProgram(e.target.value)}}><option value="web">HTML / CSS / JS</option>{Object.entries(programLanguages).map(([l,m])=><option key={l} value={l}>{m.label}</option>)}</select>
        {program&&<><select aria-label="Practice sample" value="" disabled={running||busy} onChange={e=>startProgram(language,Number(e.target.value))}><option value="" disabled>Load practice sample</option>{samples.map((sample,i)=><option key={i} value={i}>{sample.title}</option>)}</select><select aria-label="Editor theme" value={theme} onChange={e=>setTheme(e.target.value)}><option value="vs-dark">Dark editor</option><option value="vs">Light editor</option><option value="hc-black">High contrast</option></select></>}
        <Action
          label="Toggle explorer"
          icon={PanelLeft}
          aria-expanded={sidebar}
          onClick={() => setSidebar(!sidebar)}
        />
        <select
          aria-label="Open saved project"
          disabled={busy || !saved.length}
          value={project.id || ''}
          onChange={(e) => openProject(e.target.value)}
        >
          <option value="" disabled>
            {saved.length ? 'Open saved project' : 'No saved projects'}
          </option>
          {saved.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
        <button onClick={() => setDialog('new')} disabled={busy}>
          <FolderPlus size={16} />
          New
        </button>
        <input
          hidden
          style={{ display: 'none' }}
          ref={picker}
          type="file"
          accept=".html,.css,.js,.json,.md,.txt,.c,.cpp,.h,.hpp,.java,.py"
          multiple
          onChange={importFiles}
          aria-label="Import source files"
        />
        <Action
          label={program?'Import project files including entry file':'Import project files including index.html'}
          icon={Upload}
          disabled={busy}
          onClick={() => picker.current.click()}
        />
        <span className="studio-spacer" />
        <div className="layouts" role="group" aria-label="Layout">
          {[
            [Code2, 'Editor'],
            [Columns2, 'Split'],
            [Monitor, 'Preview'],
          ].map(([Icon, text]) => (
            <button
              key={text}
              aria-pressed={layout === text.toLowerCase()}
              onClick={() => setLayout(text.toLowerCase())}
            >
              <Icon size={15} />
              {program&&text==='Preview'?'Console':text}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <div className="studio-error" role="alert">
          {error}
          <Action label="Dismiss" icon={X} onClick={() => setError('')} />
        </div>
      )}
      {program&&layout==='split'&&<label className="studio-resize">Editor width <input type="range" min={30} max={70} value={ratio} onChange={e=>setRatio(Number(e.target.value))}/></label>}
      <div style={program?{'--editor-ratio':ratio+'%'}:undefined} className={(program?'program-work ':'')+'studio-work ' + (sidebar ? 'with-files ' : '') + 'show-' + layout}>
        {sidebar && (
          <aside className="explorer" aria-label="Explorer">
            <div className="pane-title">
              <FolderOpen size={16} /> Explorer
              <span className="studio-spacer" />
              <Action label="New file" icon={FilePlus2} onClick={() => fileAction('create')} />
            </div>
            <label>
              Project name
              <input
                aria-label="Project name"
                maxLength={90}
                value={project.title}
                onChange={(e) => edit({ title: e.target.value })}
                disabled={busy}
              />
            </label>
            <div className="file-list">
              {project.files.map((f) => (
                <button key={f.name} aria-pressed={active === f.name} onClick={() => choose(f.name)}>
                  <FileIcon name={f.name} />
                  {f.name}
                </button>
              ))}
            </div>
            {active !== entry && (
              <div className="file-actions">
                <button onClick={() => fileAction('rename')}>
                  <Pencil size={14} />
                  Rename
                </button>
                <Action label="Remove file" icon={Trash2} onClick={() => fileAction('delete')} />
              </div>
            )}
            <div className="explorer-note">
              <strong>{user ? 'Account storage' : 'Guest workspace'}</strong>
              <p>
                {user
                  ? 'Save to reopen on this account.'
                  : 'Saved files are shared in this browser profile.'}
              </p>
              {project.id && (
                <button disabled={busy} onClick={remove}>
                  <Trash2 size={14} />
                  Delete project
                </button>
              )}
            </div>
          </aside>
        )}
        <section className="editor-pane" hidden={layout === 'preview'} aria-label="Source editor">
          <div className="editor-tabs">
            <div className="file-tabs">
              {project.files.map((f) => (
                <button key={f.name} aria-pressed={f.name === active} onClick={() => choose(f.name)}>
                  <FileIcon name={f.name} />
                  {f.name}
                </button>
              ))}
            </div>
            <Action label="Find in file" icon={Search} onClick={() => program?api.current?.find():api.current&&openSearchPanel(api.current)} />
            {program&&<><button onClick={async()=>{if(!await api.current?.format())setMessage('No automatic formatter for this language. Use editor indentation controls.')}}>Format</button><button onClick={askTara}>Ask TARA</button></>}
          </div>
          <div className="crumbs">
            {project.title || 'Untitled'} <ChevronRight size={13} /> {active}
          </div>
          {program?<ProgrammingEditor key={epoch} file={file} history={history} api={api} onCursor={setCursor} onChange={changeContent} theme={preferences.highContrast?'hc-black':theme} fontSize={Math.round(14*(Number(preferences.fontScale)||1))}/>:<Editor
            key={epoch}
            history={history}
            file={file}
            api={api}
            onCursor={setCursor}
            onChange={changeContent}
          />}
        </section>
        <div className="preview-slot" hidden={layout === 'editor'}>
          {program?<ProgramConsole language={language} cases={cases} setCases={setCases} results={results} running={running} cancel={cancel} availability={availability}/>:<Preview
            key={run?.key || 0}
            run={run}
            stop={() => {
              setRun(null)
              setMessage('Preview stopped')
            }}
          />}
        </div>
      </div>
      <footer className="studio-status">
        <span role="status">{busy ? 'Working…' : running ? 'Compiling and executing' : dirty ? 'Unsaved changes' : message || 'Ready'}</span>
        <span className="studio-spacer" />
        <span>{cursor}</span>
        <span>{active.split('.').pop().toUpperCase()}</span>
        <span>UTF-8</span>
      </footer>
      {dialog && (
        <Dialog
          type={dialog}
          close={() => setDialog('')}
          create={(key) => {
            if(key.startsWith('program:')){startProgram(key.split(':')[1]);setDialog('');return}
            if (!allowSwitch()) return
            const p = starter(key)
            load(p)
            setDialog('')
            if (innerWidth >= 860) execute(p)
          }}
        />
      )}
    </div>
  )
}
