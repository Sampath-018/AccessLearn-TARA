import { useEffect, useRef, useState } from 'react'
import { Trash2, Square, Monitor } from 'lucide-react'

export default function Preview({ run, stop }) {
  const frame = useRef(null),
    sent = useRef(false)
  const [logs, setLogs] = useState([])
  useEffect(() => {
    const receive = (e) => {
      const data = e.data
      if (
        !frame.current ||
        e.source !== frame.current.contentWindow ||
        e.origin !== 'null' ||
        data?.source !== 'accesslearn-console' ||
        !['log', 'info', 'error', 'warn'].includes(data.kind) ||
        typeof data.text !== 'string'
      )
        return
      setLogs((items) => [...items.slice(-99), { kind: data.kind, text: data.text.slice(0, 1500) }])
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  function send() {
    if (sent.current) return
    sent.current = true
    frame.current.contentWindow.postMessage({ source: 'accesslearn-run', files: run.files }, '*')
  }
  return (
    <section className="preview-pane" aria-label="Preview and console">
      <div className="pane-title">
        <Monitor size={16} /> Preview <span className="studio-spacer" />
        {run && (
          <button onClick={stop}>
            <Square size={13} />
            Stop
          </button>
        )}
      </div>
      {run ? (
        <iframe
          ref={frame}
          title="Project preview"
          src="/api/studio-preview"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts"
          onLoad={send}
        />
      ) : (
        <p className="waiting">Press Run to preview index.html.</p>
      )}
      <div className="pane-title">
        <span className="prompt-mark">&gt;_</span> Console <span className="studio-spacer" />
        <button aria-label="Clear console" title="Clear console" onClick={() => setLogs([])}>
          <Trash2 size={15} />
        </button>
      </div>
      <div role="log" aria-label="Console output" tabIndex="0" className="studio-log">
        {logs.length ? (
          logs.map((line, i) => (
            <div key={i} className={'line-' + line.kind}>
              {line.text}
            </div>
          ))
        ) : (
          <span>Console output will appear here.</span>
        )}
      </div>
    </section>
  )
}
