export const filePattern =
  /^(?!(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\.)[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}\.(?:html|css|js|md|json|txt|c|cpp|h|hpp|java|py)$/i
export const programLanguages = Object.freeze({
  c: { label: 'C', entry: 'main.c', extensions: ['c','h'] },
  cpp: { label: 'C++', entry: 'main.cpp', extensions: ['cpp','h','hpp'] },
  java: { label: 'Java', entry: 'Main.java', extensions: ['java'] },
  python: { label: 'Python', entry: 'main.py', extensions: ['py'] },
})
export function projectLanguage(files) {
  if (!Array.isArray(files)) return null
  if (files.some(f=>f?.name==='index.html')) return 'web'
  return Object.keys(programLanguages).find(l=>files.some(f=>f?.name===programLanguages[l].entry)) || null
}
export function projectEntry(language){return programLanguages[language]?.entry || 'index.html'}
export function projectError({ title, files }) {
  if (typeof title !== 'string' || !title.trim() || title.length > 90 || title.includes('\0'))
    return 'Give the project a name of up to 90 characters.'
  if (!Array.isArray(files) || !files.length || files.length > 20)
    return 'Keep 1 to 20 files per project.'
  const language=projectLanguage(files)
  if(!language)return 'Keep index.html as the entry page, or main.c, main.cpp, Main.java or main.py for a programming project.'
  const allowed=language==='web'?['html','css','js','md','json','txt']:[...programLanguages[language].extensions,'txt','md']
  if (files.some(file=>!file||typeof file.name!=='string'||!filePattern.test(file.name)||typeof file.content!=='string'||file.content.includes('\0')||!allowed.includes(file.name.split('.').at(-1).toLowerCase())))
    return 'Use short, compatible filenames for this language. Only letters, numbers, dots, dashes and underscores are allowed.'
  if (new Set(files.map(file=>file.name.toLowerCase())).size!==files.length)
    return 'Each file needs a different name.'
  if (new TextEncoder().encode(JSON.stringify(files)).length>262144)
    return 'This project exceeds 256 KiB. Save a smaller version.'
  return ''
}
