import react from '@vitejs/plugin-react'
import { join } from 'node:path'
import { defineConfig } from 'vite'
import { offeredIn } from '../scripts/app-words/offered'

const LOCAL_API = 'http://127.0.0.1:8787'

const FOLDER = join(import.meta.dirname, 'src/copy/languages')

export default defineConfig({
  define: { 'import.meta.env.OFFERED_LANGUAGES': JSON.stringify(offeredIn(FOLDER)) },
  plugins: [react()],
  // The oldest phones we work on, as docs/FRONTEND.md says. Without it, styles for small screens are left out there.
  build: { target: ['safari15.4', 'chrome108'] },
  server: {
    // The same as web/, because the API accepts changes only from this address. So only one design runs at a time.
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: LOCAL_API, rewrite: (path) => path.replace(/^\/api/, '') },
      '/files': LOCAL_API,
    },
  },
})
