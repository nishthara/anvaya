import { connect, createServer } from 'node:net'
import type { AddressInfo, Server } from 'node:net'
import { join } from 'node:path'
import { pipeline } from 'node:stream'
import { afterAll } from 'vitest'
import { build, preview } from 'vite'
import { temporaryFolders } from '../../support/temporary'

const ROOT = join(import.meta.dirname, '../../..')
const newFolder = temporaryFolders()

const kept = new Map<number, Server>()
const portOf = (server: Pick<Server, 'address'>) => (server.address() as AddressInfo).port

/** A port for the website, so that the API can be told before the website is there. Nobody else gets it meanwhile. */
export async function freePort(): Promise<number> {
  const server = createServer().unref()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  kept.set(portOf(server), server)
  return portOf(server)
}

/**
 * Builds one design, `web` or `web-grey`, and serves it with the API behind it. Closed after the tests. Vite's own server
 * for writing code asks for every file by itself, at each address anew. With several tests at the same time that took
 * longer than anybody waits for a page, and tests failed that had nothing wrong.
 */
export async function startDesign(folder: string, port: number, api: string): Promise<void> {
  const root = join(ROOT, folder)
  const outDir = await newFolder()
  const all = { root, configFile: join(root, 'vite.config.ts'), logLevel: 'error' as const }
  await build({ ...all, build: { outDir, emptyOutDir: true, minify: false, reportCompressedSize: false } })
  const site = await preview({
    ...all,
    build: { outDir },
    preview: {
      ...{ host: '127.0.0.1', port: 0 },
      proxy: { '/api': { target: api, rewrite: (path) => path.replace(/^\/api/, '') }, '/files': api },
    },
  })
  // Whoever comes to the kept port is passed on, byte for byte.
  const door = kept.get(port)
  if (!door) throw new Error('Ask freePort for the port')
  const inside = portOf(site.httpServer)
  door.on('connection', (caller) => {
    pipeline(caller, connect(inside, '127.0.0.1'), caller, () => undefined)
  })
  afterAll(async () => {
    door.close()
    await site.close()
  })
}
