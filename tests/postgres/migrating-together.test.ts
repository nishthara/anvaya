import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import { copyRepository, runsScripts } from '../support/terminal'
import { temporaryFolders } from '../support/temporary'
import { APP_ROLE, oneAtATime, realDatabase } from './support/database'
import { encrypted } from './support/encrypted'

const SLOW = 90_000
const real = realDatabase({ empty: true })
const server = encrypted(() => real().url)
const run = runsScripts()
const newFolder = temporaryFolders()
let house: string

beforeAll(async () => {
  house = await newFolder()
  await copyRepository(house, '')
}, SLOW)

it(
  'three deployments at once run each migration only once, and all of them end well',
  async () => {
    const folder = await newFolder()
    const put = (name: string, sql: string) => writeFile(join(folder, name), sql)
    await put('0001_table.sql', 'select pg_sleep(1); create table seen (what text);')
    await put('0002_first.sql', `select pg_sleep(1); insert into seen values ('first');`)
    await put('0003_second.sql', `insert into seen values ('second');`)
    const { url, certificate } = server()
    const env = { DATABASE: 'supabase', DATABASE_URL: url, DATABASE_CA: certificate, MIGRATIONS_FOLDER: folder }
    const commands = [1, 2, 3].map(() => run(house, 'migrate', env))
    const codes = await Promise.all(commands.map(({ ended }) => ended))
    expect(codes, commands.map(({ output }) => output()).join('\n')).toEqual([0, 0, 0])
    const { rows } = await real().pool.query('select what from seen order by 1')
    expect(rows).toEqual([{ what: 'first' }, { what: 'second' }])
  },
  SLOW,
)

it(
  "the real migrations run on a real Postgres, and later ones stop where the app's login has lost a setting",
  async () => {
    const { url, certificate } = server()
    const { pool } = real()
    await pool.query('drop schema public cascade; create schema public')
    const { rows: schemas } = await pool.query<{ name: string }>(
      `select quote_ident(nspname) as name from pg_namespace
        where nspname not like 'pg\\_%' and nspname not in ('information_schema', 'public')`,
    )
    for (const { name } of schemas) await pool.query(`drop schema ${name} cascade`)
    const migrate = async () => {
      const command = run(house, 'migrate', { DATABASE: 'supabase', DATABASE_URL: url, DATABASE_CA: certificate })
      return { code: await command.ended, output: command.output() }
    }
    // Also these change the login that all databases here have in common.
    await oneAtATime(async () => {
      const first = await migrate()
      expect(first.code, first.output).toBe(0)
      const byHand = {
        jit: `alter role ${APP_ROLE} set jit = 'off'`,
        lock_timeout: `alter role ${APP_ROLE} set lock_timeout = '5s'`,
        idle_in_transaction_session_timeout: `alter role ${APP_ROLE} set idle_in_transaction_session_timeout = '30s'`,
      }
      try {
        for (const name of Object.keys(byHand)) await pool.query(`alter role ${APP_ROLE} reset ${name}`)
        const without = await migrate()
        expect(without.code, without.output).toBe(1)
        for (const sql of Object.values(byHand)) expect(without.output).toContain(`${sql};`)
        expect(without.output).not.toContain('statement_timeout')
        expect(without.output).not.toContain('up to date')
      } finally {
        for (const sql of Object.values(byHand)) await pool.query(sql)
      }
      expect((await migrate()).code).toBe(0)
    })
    const { rows } = await pool.query(`select 1 from pg_tables where schemaname = 'public' and tablename = 'person'`)
    expect(rows).toHaveLength(1)
  },
  SLOW,
)
