import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { offeredIn } from '../scripts/app-words/offered'

const LOCAL_API = 'http://127.0.0.1:8787'

/** One set of words for both designs. */
const FOLDER = join(import.meta.dirname, '../web-grey/src/copy/languages')

/** Only api/wrangler.jsonc knows where Anvaya lives, so the page asks there when it is built. */
function saysWhereItLives(): Plugin {
  const file = join(import.meta.dirname, '../api/wrangler.jsonc')
  const { config } = ts.parseConfigFileTextToJson(file, readFileSync(file, 'utf8')) as {
    config: { vars: { WEB_ORIGIN: string } }
  }
  return {
    name: 'says-where-it-lives',
    transformIndexHtml: (page) => page.replaceAll('WHERE_IT_LIVES', config.vars.WEB_ORIGIN),
  }
}

export default defineConfig({
  define: { 'import.meta.env.OFFERED_LANGUAGES': JSON.stringify(offeredIn(FOLDER)) },
  plugins: [react(), saysWhereItLives()],
  // The oldest we work on, as docs/FRONTEND.md says. Newer CSS for small screens is skipped there.
  build: { target: ['safari15.4', 'chrome108'] },
  server: {
    // The same as web/, because the API accepts changes only from this address. So only one design runs at a time.
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: LOCAL_API, ws: true, rewrite: (path) => path.replace(/^\/api/, '') },
      '/files': LOCAL_API,
    },
  },
})
