import {narrate} from './tara-speech'
import { useEffect, useRef, useState } from 'react'
import { Volume2, Pause, Play, Square } from 'lucide-react'
export default function Listen({ text, rate }) {
  const [status, setStatus] = useState('idle'),
    [error, setError] = useState('')
  const run=useRef(0),session=useRef(null)
  const available=true
  function stop() {
    run.current++
    session.current?.cancel()
    setStatus('idle')
  }
  useEffect(() => {
    setStatus('idle')
    return () => {
      run.current++
      session.current?.cancel()
    }
  }, [text, rate])
  function read() {
    if (!available) return
    if (status === 'paused') {
      session.current?.resume()
      setStatus('reading')
      return
    }
    if (status === 'reading') {
      session.current?.pause()
      setStatus('paused')
      return
    }
    setError('')
    const token = ++run.current
    const chunks =
      text
        .match(/[^.!?\n]+[.!?]*|[.!?]+/g)
        ?.flatMap((sentence) => sentence.match(/.{1,170}(?:\s+|$)|.{1,170}/g) || []) || []
    function next() {
      if (token !== run.current) return
      if (!chunks.length) {
        setStatus('idle')
        return
      }
      session.current=narrate(chunks.shift(),{rate,done:next,cancelled:()=>setStatus('idle'),failed:m=>{setStatus('idle');setError(m)}})
    }
    session.current?.cancel()
    setStatus('reading')
    next()
  }
  return (
    <div className="listen-line">
      <div className="row-actions">
        <button disabled={!available} type="button" className="secondary small" onClick={read}>
          {status === 'reading' ? (
            <>
              <Pause size={16} />
              Pause reading
            </>
          ) : status === 'paused' ? (
            <>
              <Play size={16} />
              Resume reading
            </>
          ) : (
            <>
              <Volume2 size={17} />
              Read aloud
            </>
          )}
        </button>
        {status !== 'idle' && (
          <button className="text-button" type="button" onClick={stop}>
            <Square size={14} />
            Stop reading
          </button>
        )}
        <small>{available ? rate + '× · TARA voice' : 'Speech unavailable in this browser'}</small>
      </div>
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
    </div>
  )
}
