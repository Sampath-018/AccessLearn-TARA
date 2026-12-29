import { zipSync, strToU8 } from 'fflate'
import { api } from '../services/api'
const key = 'accesslearn-studio.guest.v1'
function guestList() {
  return JSON.parse(localStorage.getItem(key) || '[]')
}
export const projects = {
  async list(user) {
    return user
      ? (await api('/studio')).projects
      : guestList().map(({ id, title, revision }) => ({ id, title, revision }))
  },
  async open(user, id) {
    if (user) return api('/studio/' + id)
    const p = guestList().find((x) => x.id === id)
    if (!p) throw new Error('Project no longer available. Reload to see your latest projects.')
    return p
  },
  async write(user, { id, revision, title, files }, remove = false) {
    if (user)
      return api('/studio' + (id ? '/' + id : ''), {
        method: remove ? 'DELETE' : id ? 'PUT' : 'POST',
        body: remove ? { revision } : { title, files, revision },
      })
    const saved = guestList()
    if (id && saved.find((x) => x.id === id)?.revision !== revision)
      throw new Error('Project changed in another tab. Download your copy before reloading.')
    const other = saved.filter((x) => x.id !== id)
    const record = { id: id || crypto.randomUUID(), title, revision: (revision || 0) + 1 }
    if (!remove) other.unshift({ ...record, files })
    try {
      localStorage.setItem(key, JSON.stringify(other))
    } catch {
      throw new Error('Browser storage is full or disabled. Download a ZIP to keep this project.')
    }
    return record
  },
}
export function download(project) {
  const data = Object.fromEntries(project.files.map((f) => [f.name, strToU8(f.content)]))
  data['Project.code-workspace'] = strToU8(
    JSON.stringify({ folders: [{ path: '.' }], settings: { 'editor.tabSize': 2 } }, null, 2)
  )
  const url = URL.createObjectURL(new Blob([zipSync(data)], { type: 'application/zip' }))
  const a = document.createElement('a')
  a.href = url
  a.download = (project.title.replace(/[^a-z0-9_-]+/gi, '-') || 'project') + '-source.zip'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
