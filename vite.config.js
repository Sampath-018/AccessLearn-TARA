import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const edition = JSON.parse(readFileSync(new URL('./edition.json', import.meta.url))).version
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const optimized = edition >= 8 && !mode.startsWith('baseline')
  return {
    plugins: [react()],
    define: { __EDITION__: JSON.stringify(edition), __OPTIMIZED__: JSON.stringify(optimized) },
    resolve: { alias: {
      '@studio-monaco': fileURLToPath(new URL(existsSync(new URL('./node_modules/monaco-editor/package.json', import.meta.url))?'./src/studio/MonacoEngine.js':'./src/studio/MonacoUnavailable.js', import.meta.url)),
      '@research-pages': fileURLToPath(new URL(edition<7?'./src/pages/research-disabled.jsx':'./src/pages/research-load-'+(optimized?'optimized':'baseline')+'.jsx', import.meta.url)),
      '@diagnostics': fileURLToPath(new URL(edition<7?'./src/components/DiagnosticsDisabled.jsx':'./src/components/Diagnostics.jsx',import.meta.url)),
      '@audit-engine': fileURLToPath(new URL('./src/services/audit-'+(optimized?'optimized':'baseline')+'.js', import.meta.url)),
      ...(mode.includes('profile') ? { 'react-dom/client': 'react-dom/profiling' } : {}),
    } },
    server: { port: 5173, strictPort: true, proxy: { '/api': { target: `http://127.0.0.1:${env.PORT || 3001}`, changeOrigin: false } } },
    build: { sourcemap: false },
  }
})
