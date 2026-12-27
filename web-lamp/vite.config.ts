import react from '@vitejs/plugin-react'
import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import { offeredIn } from '../scripts/app-words/offered'

const LOCAL_API = 'http://127.0.0.1:8787'

const SRC = join(import.meta.dirname, 'src')
const GREY = join(import.meta.dirname, '../web-grey/src')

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

/**
 * The pages are grey's. Where src/parts or src/screens has a file at the same place as one of grey's, that one is taken
 * instead, wherever it is asked for. Only itself can still ask for grey's. src/instead.ts makes sure that they fit.
 */
function takesItsOwn(): Plugin {
  return {
    name: 'takes-its-own',
    enforce: 'pre',
    async resolveId(asked, from, options) {
      if (!from || !asked.startsWith('.')) return null
      const found = await this.resolve(asked, from, { ...options, skipSelf: true })
      const [file = ''] = found?.id.split('?') ?? []
      const place = relative(GREY, file)
      if (!/^(?:parts|screens)\/.*\.tsx?$/u.test(place)) return null
      const own = join(SRC, place)
      return existsSync(own) && own !== from ? own : null
    },
  }
}

/** Grey draws the arrow of a list into its styles, which the live page may not show. The lamp has it as a file. */
function drawsNothingIntoStyles(): Plugin {
  return {
    name: 'draws-nothing-into-styles',
    enforce: 'pre',
    transform: (code, id) => (id.endsWith('.css') ? code.replace(/url\("data:[^"]*"\)/gu, 'none') : null),
  }
}

export default defineConfig({
  define: { 'import.meta.env.OFFERED_LANGUAGES': JSON.stringify(offeredIn(FOLDER)) },
  plugins: [takesItsOwn(), drawsNothingIntoStyles(), react(), saysWhereItLives()],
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
