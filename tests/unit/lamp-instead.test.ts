import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '../..')
const [LAMP, GREY] = [join(ROOT, 'web-lamp/src'), join(ROOT, 'web-grey/src')]

/** At the same place as one of grey's, as the build looks for them. */
const own = ['parts', 'screens']
  .flatMap((folder) => readdirSync(join(LAMP, folder)).map((file) => `${folder}/${file}`))
  .filter((file) => existsSync(join(GREY, file)))

it('each file that the lamp has instead of one of grey’s is compared with it', () => {
  const compared = readFileSync(join(LAMP, 'instead.ts'), 'utf8')
  expect(own).toContain('screens/home.tsx')
  const missing = own.filter((file) => !compared.includes(`web-grey/src/${file.replace(/\.tsx?$/, '')}'`))
  expect(missing).toEqual([])
})
