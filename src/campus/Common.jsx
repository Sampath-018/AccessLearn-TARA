import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useResource } from '../hooks/useResource'
import { State, Feedback } from '../components/Common'
import { csvCell } from '../../shared/research.mjs'
import { api } from '../services/api'
import { Download, Search } from 'lucide-react'
export const root = '/admin/campus'
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('')
  async function send(path, method, body, success) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await api(path, { method, body })
      const text = success(result)
      if (typeof text === 'string') setMessage(text)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    send,
    clear: () => {
      setMessage('')
      setError('')
    },
    feedback: <Feedback error={error} message={message} />,
  }
}
export function CourseChoice({ children, guard = () => true }) {
  const state = useResource('/admin/courses')
  const [params, setParams] = useSearchParams()
  const list = state.data?.courses || []
  const selected = list.find((c) => c.id === params.get('course')) || list[0]
  return (
    <>
      <State {...state} retry={state.reload} />
      {state.data &&
        (!selected ? (
          <p className="notice">Add a course first in the Courses section.</p>
        ) : (
          <>
            <div className="panel form-row course-choice">
              <label>
                Choose course
                <select
                  value={selected.id}
                  onChange={(e) => {
                    if (guard()) setParams({ ...Object.fromEntries(params), course: e.target.value })
                  }}
                >
                  {list.map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.title}
                      {c.published ? '' : ' • Draft'}
                    </option>
                  ))}
                </select>
              </label>
              <span className={'state-chip ' + (selected.published ? 'present' : 'excused')}>
                {selected.published ? 'Published' : 'Draft'}
              </span>
            </div>
            <div key={selected.id}>{children(selected)}</div>
          </>
        ))}
    </>
  )
}
export function SearchBox({ value, change, placeholder = 'Search by name or email' }) {
  return (
    <label className="search-field">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        type="search"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  )
}
export const match = (s, q) => (s.name + ' ' + s.email).toLowerCase().includes(q.trim().toLowerCase())
export function Export({ name, labels, rows, children }) {
  function save() {
    const csv = [labels, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'AccessLearn-' + name + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <button className="secondary small no-print" disabled={!rows.length} onClick={save} type="button">
      <Download size={16} />
      {children || 'Export CSV'}
    </button>
  )
}
export function Person({ person }) {
  return (
    <div className="person">
      <span aria-hidden="true">
        {person.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')
          .toUpperCase()}
      </span>
      <div>
        <strong>{person.name}</strong>
        <small>{person.email}</small>
      </div>
    </div>
  )
}
export function Table({ label, columns, children }) {
  return (
    <div className="table-wrap sheet" role="region" aria-label={label} tabIndex="0">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th scope="col" key={c}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
export function localDate() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
