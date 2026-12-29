import { useLayoutEffect, useRef } from 'react'
import { basicSetup } from 'codemirror'
import { EditorView } from '@codemirror/view'
import { EditorState } from '@codemirror/state'
import { HighlightStyle, syntaxHighlighting, StreamLanguage } from '@codemirror/language'
import { oneDarkTheme, oneDarkHighlightStyle, color } from '@codemirror/theme-one-dark'
import { javascript } from '@codemirror/lang-javascript'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { json } from '@codemirror/lang-json'
import { markdown } from '@codemirror/lang-markdown'
import {autocompletion,completeFromList} from '@codemirror/autocomplete'
import {keywordsFor} from './program-keywords'

// Keep comments and metadata legible on the highlighted cursor line.
const palette = { [color.stone]: '#a5b5cc', [color.coral]: '#ff8b98', [color.violet]: '#df99f6' }
const syntax = syntaxHighlighting(
  HighlightStyle.define(
    oneDarkHighlightStyle.specs.map((rule) => ({ ...rule, color: palette[rule.color] || rule.color }))
  )
)
const programming = StreamLanguage.define({token(stream){if(stream.eatSpace())return null;if(stream.match(/^(?:\/\/|#(?!include))[^\n]*/))return 'comment';if(stream.match(/^"(?:\\.|[^"\\])*"|^'(?:\\.|[^'\\])*'/))return 'string';if(stream.match(/^\b(?:int|double|char|float|void|long|boolean|bool|class|public|private|static|def|import|from|return|if|else|elif|while|for|in|break|continue|new|try|catch|except|include|using|namespace|print|const|struct|True|False|None)\b/))return 'keyword';if(stream.match(/^\d+(?:\.\d+)?/))return 'number';stream.next();return null}})
const modes = { html, css, js: javascript, json, md: markdown, c:()=>programming, cpp:()=>programming, h:()=>programming, hpp:()=>programming, java:()=>programming, py:()=>programming }
export function Editor({ file, api, history, onChange, onCursor, theme="vs-dark",fontSize }) {
  const host = useRef(null)
  const current = useRef()
  current.current = { onChange, onCursor }
  useLayoutEffect(() => {
    const ext=file.name.split('.').pop().toLowerCase(),mode=modes[ext],words=keywordsFor(ext)
    const cacheKey=file.name+'::'+theme+'::'+(fontSize||0)
    const position = (state) => {
      const pos = state.selection.main.head,
        line = state.doc.lineAt(pos)
      current.current.onCursor('Ln ' + line.number + ', Col ' + (pos - line.from + 1))
    }
    const cache = history.current
    const state =
      (cache.get(cacheKey)?.doc.toString()===file.content?cache.get(cacheKey):null) ||
      EditorState.create({
        doc: file.content,
        extensions: [
          basicSetup,
          theme==='vs'||theme==='hc-light'?[EditorView.theme({'&':{background:'#fff',color:'#182233'},'.cm-content':{caretColor:'#182233'},'.cm-gutters':{background:'#eef2f6',color:'#35445a'},'.cm-activeLine':{background:'#e4ecf7'}})]:[oneDarkTheme,syntax],
          theme==='hc-black'?[EditorView.theme({'&':{background:'#000',color:'#fff'},'.cm-gutters':{background:'#000',color:'#fff'},'.cm-activeLine':{background:'#203840'}})]:[],
          words.length?autocompletion({override:[completeFromList(words.map(label=>({label,type:'keyword'})))]}):[],
          fontSize?EditorView.theme({".cm-content, .cm-gutters":{fontSize:fontSize+"px"}}):[],
          EditorView.lineWrapping,
          mode ? mode() : [],
          EditorView.contentAttributes.of({
            'aria-label': 'Edit ' + file.name,
            'aria-multiline': 'true',
            spellcheck: 'false',
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) current.current.onChange(file.name, update.state.doc.toString())
            if (update.selectionSet || update.docChanged) position(update.state)
          }),
        ],
      })
    const view = new EditorView({ parent: host.current, state })
    api.current = view
    position(view.state)
    return () => {
      cache.set(cacheKey, view.state)
      view.destroy()
      api.current = null
    }
  }, [file.name, history, api, theme, fontSize])
  return <div ref={host} className={"cm-host editor-theme-"+theme} />
}
