import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { bodyOf, KEPT } from '../../scripts/kept-questions'
import { createTestDatabase } from '../support/database'

const CORE = fileURLToPath(new URL('../../api/src/core', import.meta.url))

it.each(KEPT)('the database asks what the rules say now: $name', async (question) => {
  const db = await createTestDatabase()
  const { rows } = await db.query<Record<string, unknown>>(
    `select prosrc = $2 as "isTheSame", oidvectortypes(proargtypes) as takes, prosecdef as "asItsOwner", provolatile as changes,
            proconfig as settings
       from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`,
    [question.name, bodyOf(question)],
  )
  const types = question.takes.map((type) => (type === 'timestamptz' ? 'timestamp with time zone' : type))
  expect(
    rows,
    `A rule has changed. Give ${question.name} the next number, and run npm run kept-questions -- <the new migration>`,
  ).toEqual([
    {
      isTheSame: true,
      takes: types.join(', '),
      asItsOwner: false,
      changes: 's',
      settings: ['plan_cache_mode=force_generic_plan', 'jit=off'],
    },
  ])
})

it('all of them are looked at here', async () => {
  const files = (await readdir(CORE, { recursive: true })).filter((name) => name.endsWith('.ts'))
  const texts = await Promise.all(files.map((name) => readFile(`${CORE}/${name}`, 'utf8')))
  const made = texts.join('\n').match(/ = keptQuestion</g) ?? []
  expect(made).toHaveLength(KEPT.length)
  expect(new Set(KEPT.map(({ name }) => name)).size).toBe(KEPT.length)
})
