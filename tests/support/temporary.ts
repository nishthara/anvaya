import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll } from 'vitest'
import { clearAway } from '../../scripts/integrate/afterwards.js'

const folders: string[] = []
// Said before any other helper says what it does afterwards, so it happens last. Removed under a server that is still
// running, a folder would be made again by whatever that server writes next.
afterAll(() => Promise.all(folders.map(clearAway)))

/** Makes empty folders, and removes them when this file's tests are done. */
export function temporaryFolders(): () => Promise<string> {
  return async () => {
    const folder = await mkdtemp(join(tmpdir(), 'anvaya-'))
    folders.push(folder)
    return folder
  }
}
