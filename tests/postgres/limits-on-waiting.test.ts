import { Client } from 'pg'
import type { Output } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { newPerson, send } from '../support/circles'
import { appaIn, FAMILY, must, QUESTION } from '../support/people'
import { writes } from '../support/timelines'
import { asTheApp, oneAtATime, realDatabase, transaction } from './support/database'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'
import { aFamily } from './support/writes'

const SLOW = 60_000
const database = realDatabase()
let outside: Outside
let server: Server

beforeEach(async () => {
  await database().pool.query('truncate person, circle cascade')
  outside = createOutside(database())
  server = outside.startServer()
})
afterEach(async () => {
  await outside.settle()
})

const countOf = async (table: string) => (await database().pool.query(`select 1 from ${table}`)).rowCount
const counts = () => Promise.all(['thread', 'turn', 'sent_once'].map(countOf))

it(
  'a change that waits for somebody else ends after five seconds, leaves nothing behind, and works the next time',
  async () => {
    const { pool } = database()
    const { call } = await newPerson(server, 'Arjun')
    const circle = must(await call('startCircle', FAMILY))
    const asks = { circleId: circle.id, tellerId: appaIn(circle), question: QUESTION, withoutJoining: true }
    const ask = () => send<Output<'ask'>>(call, 'ask', { ...asks, sendId: SEND_ID })
    const before = await counts()
    await transaction(pool, async (tx) => {
      await tx.query('select 1 from circle where id = $1 for update', [circle.id])
      const began = performance.now()
      // The screens say "That didn't work. Please try again in a moment." to this.
      expect(await ask()).toEqual({ ok: false, error: 'internal' })
      const seconds = (performance.now() - began) / 1000
      expect(seconds).toBeGreaterThan(4)
      expect(seconds).toBeLessThan(10)
      expect(await counts()).toEqual(before)
    })
    expect(outside.problems.splice(0)).toHaveLength(1)
    must(await ask())
    must(await ask())
    expect(await countOf('thread')).toBe(1)
  },
  SLOW,
)
const SEND_ID = '6d1f2f0e-7c1c-4a51-9f0b-0f6f3c0f1a11'

it(
  'what a dead worker holds is let go, and what was paid for meanwhile is kept instead of paid for again',
  async () => {
    const { pool, url } = database()
    const [arjun, ravi, meera, diya] = [
      await newPerson(server, 'Arjun'),
      await newPerson(server, 'Ravi'),
      await newPerson(server, 'Meera'),
      await newPerson(server, 'Diya'),
    ]
    const { storyId } = await aFamily(pool, { arjun, ravi, meera, diya })
    await outside.settle()
    await pool.query(`update person set language = 'ta-IN' where id = $1`, [meera.id])
    await pool.query(`insert into consent (person_id, kind, granted) values ($1, 'ai_processing', true)`, [meera.id])
    await pool.query('update turn set with_ai = true where id = $1', [storyId])
    await pool.query(`insert into job (turn_id, kind) values ($1, 'translate')`, [storyId])
    outside.ai.calls.length = 0

    let options = ''
    // One file takes limits away for a moment, and only while nobody else is in here.
    await oneAtATime(async () => {
      options = await asTheApp(pool)
    })
    const dead = new Client({ connectionString: url.href, options })
    const wasLetGo = new Promise<string | undefined>((resolve) => {
      dead.on('error', (error: Error & { code?: string }) => {
        if (error.code !== undefined) resolve(error.code)
      })
    })
    await dead.connect()
    await dead.query('begin')
    await dead.query('select 1 from turn where id = $1 for update', [storyId])

    // As in two minutes.
    await server.tick()
    await server.tick()
    expect(outside.ai.calls).toEqual(['translate'])
    expect(await countOf(`derived where turn_id = '${storyId}' and kind = 'translation'`)).toBe(1)
    expect(await countOf(`job where turn_id = '${storyId}' and status = 'done'`)).toBe(1)
    expect(outside.problems).toEqual([])
    expect(await wasLetGo).toBe('25P03')
  },
  SLOW,
)

it(
  'a look that was paid for is kept too, although its own row is held for longer than anybody waits',
  async () => {
    const { call } = await newPerson(server, 'Arjun')
    const circle = must(await call('startCircle', FAMILY))
    await outside.settle()
    let letGo = (): void => undefined
    const held = new Promise<void>((resolve) => (letGo = resolve))
    let holds: Promise<unknown> = Promise.resolve()
    outside.safety.before = async () => {
      outside.safety.before = () => Promise.resolve()
      await new Promise<void>((resolve) => {
        holds = transaction(database().pool, async (tx) => {
          await tx.query('lock table safety_look in share mode')
          resolve()
          await held
        })
      })
      setTimeout(letGo, 7000)
    }
    await writes(call, 'Good morning', [circle])
    await holds
    await outside.settle()
    await server.tick()
    expect(outside.safety.asked.filter(({ content }) => content === 'Good morning')).toHaveLength(1)
    expect(outside.problems).toEqual([])
  },
  SLOW,
)
