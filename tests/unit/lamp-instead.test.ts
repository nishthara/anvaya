import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '../..')
const [LAMP, GREY] = [join(ROOT, 'web-lamp/src'), join(ROOT, 'web-grey/src')]
const plain = (file: string) => file.replace(/\.tsx?$/, '')

const here = ['parts', 'screens']
  .flatMap((folder) =>
    readdirSync(join(LAMP, folder), { recursive: true, encoding: 'utf8' }).map((file) => `${folder}/${file}`),
  )
  .filter((file) => /\.tsx?$/.test(file))
/** At the same place as one of grey's, as the build looks for them. */
const own = here.filter((file) => existsSync(join(GREY, file)))

it('each file that the lamp has instead of one of grey’s is compared with it', () => {
  const compared = readFileSync(join(LAMP, 'instead.ts'), 'utf8')
  expect(own).toContain('screens/home.tsx')
  expect(own.filter((file) => !compared.includes(`web-grey/src/${plain(file)}'`))).toEqual([])
})

it('no file of the lamp is missed by the build because it only ends differently', () => {
  const other = (file: string) => plain(file) + (file.endsWith('x') ? '.ts' : '.tsx')
  expect(here.filter((file) => existsSync(join(GREY, other(file))))).toEqual([])
})

it('the lamp has all of grey’s styles, in the same order, and its own after them', () => {
  const stylesIn = (folder: string) =>
    [...readFileSync(join(folder, 'main.tsx'), 'utf8').matchAll(/^import '(.+\.css)'$/gmu)].map(([, file = '']) => file)
  const greys = stylesIn(GREY).map((file) => file.replace('./', '../../web-grey/src/'))
  expect(greys.length).toBeGreaterThan(5)
  expect(stylesIn(LAMP).slice(0, greys.length)).toEqual(greys)
})

/** Grey's home as it was when somebody last compared the lamp's own home with it, line by line. */
const HOME_AS_COMPARED = 'bd2af5a0ffb1cc84'

it('grey’s home has not changed since the lamp’s was compared with it', () => {
  const now = createHash('sha256')
    .update(readFileSync(join(GREY, 'screens/home.tsx')))
    .digest('hex')
    .slice(0, 16)
  const next = 'Look whether web-lamp/src/screens/home.tsx needs the same change. Then put this fingerprint here'
  expect(now, next).toBe(HOME_AS_COMPARED)
})
