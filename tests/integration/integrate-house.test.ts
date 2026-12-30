import { mkdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, it } from 'vitest'
import { openHouse, PROJECT } from '../../scripts/integrate/house.js'
import { VOICES } from '../support/made/voices'
import { temporaryFolders } from '../support/temporary'

const newFolder = temporaryFolders()

/** The real backend, but whichever port it is told, somebody else has it first. */
const TAKEN_FIRST = `
import { createServer } from 'node:net'
const port = Number(process.env.PORT)
const other = createServer((caller) => caller.destroy()).unref()
if (port !== 0) await new Promise((done) => other.listen(port, '127.0.0.1', done))
await import(${JSON.stringify(pathToFileURL(join(PROJECT, 'api/run-local.js')).href)})
`

it('a backend starts for the films even when every port that was free a moment ago is taken', async () => {
  const [project, voice] = [await newFolder(), join(await newFolder(), 'voice.wav')]
  await writeFile(voice, VOICES['audio/wav']?.() ?? '')
  await mkdir(join(project, 'api'))
  await writeFile(join(project, 'api/run-local.js'), TAKEN_FIRST)
  await symlink(join(PROJECT, 'shared'), join(project, 'shared'))

  const house = await openHouse('http://localhost:5999', voice, project)
  try {
    expect((await fetch(`http://127.0.0.1:${String(house.port)}/health`)).ok).toBe(true)
    expect(await house.hasNews()).toBe(false)
  } finally {
    await house.close()
  }
}, 90_000)
