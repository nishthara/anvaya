import { access, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runnerImport } from 'vite'

/**
 * Writes the functions that no migration has yet into a new one.
 *
 *   npm run kept-questions -- 0310_kept_plans.sql
 */
const MIGRATIONS = join(import.meta.dirname, '../db/migrations')
const SAYS = `-- Written by \`npm run kept-questions\` from the rules in api/src, which api/src/core/kept-question.ts explains. Postgres
-- keeps the plan of each of these questions, instead of planning it anew each time.
`
const [name = ''] = process.argv.slice(2)
if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(name)) stop('Say the name of the new migration, such as 0310_kept_plans.sql.')
const file = join(MIGRATIONS, name)
if (
  await access(file).then(
    () => true,
    () => false,
  )
)
  stop(`${name} is there already. Migrations only move forward.`)

const { module } = await runnerImport(join(import.meta.dirname, 'kept-questions.ts'), {
  configFile: false,
  logLevel: 'silent',
})
const there = (
  await Promise.all((await readdir(MIGRATIONS)).map((one) => readFile(join(MIGRATIONS, one), 'utf8')))
).join()
const missing = module.KEPT.filter(
  (/** @type {{ name: string }} */ one) => !there.includes(`create function ${one.name}(`),
)
if (missing.length === 0) stop('Every one of them is in a migration already.')
await writeFile(file, [SAYS, ...missing.map(module.functionOf)].join('\n'))
process.stdout.write(`${name}: ${missing.map((/** @type {{ name: string }} */ one) => one.name).join(', ')}\n`)

/** @param {string} why */
function stop(why) {
  process.stderr.write(`${why}\n`)
  process.exit(1)
}
