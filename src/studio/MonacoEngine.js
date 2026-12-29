import * as monaco from 'monaco-editor/esm/vs/editor/editor.main.js'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker'
import {keywordsFor} from './program-keywords'
self.MonacoEnvironment={getWorker:()=>new EditorWorker()}
for(const language of ['cpp','java','python'])monaco.languages.registerCompletionItemProvider(language,{provideCompletionItems(model,position){const word=model.getWordUntilPosition(position),range={startLineNumber:position.lineNumber,endLineNumber:position.lineNumber,startColumn:word.startColumn,endColumn:word.endColumn};const names=language==='cpp'?[...new Set([...keywordsFor('c'),...keywordsFor('cpp')])]:keywordsFor(language);return {suggestions:names.map(label=>({label,kind:monaco.languages.CompletionItemKind.Keyword,insertText:label,range}))}}})
export {monaco}

