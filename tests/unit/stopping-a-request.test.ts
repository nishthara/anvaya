import { expect, it } from 'vitest'
import type { DatabasePort } from '../../api/src/integrations/ports'
import { stoppable } from '../postgres/support/stopping'

/** The tests with a real Postgres stop a request after each of its questions. What it leaves to the background isn't one. */
const soon = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
function database() {
  const answers: DatabasePort = {
    query: async <Row>() => {
      await soon()
      return [] as Row[]
    },
    transaction: (work) => soon().then(() => work(answers)),
  }
  return stoppable(answers)
}

/** Asks for itself, begins works that nobody waits for, and waits for one that it had given to the background too. */
async function request(db: ReturnType<typeof database>, begun: Promise<void>[]) {
  const works = async (name: string) => {
    for (const step of [1, 2, 3]) await db.query(`${name} ${String(step)}`)
  }
  const changes = async (name: string) => {
    await db.transaction((tx) => tx.query(`${name} inside`))
    await db.query(`${name} after`)
  }
  const leaves = (...works: Promise<void>[]) => {
    const work = Promise.all(works)
    begun.push(work.then(() => undefined))
    db.leaves(work)
    return work
  }
  const looks = async () => {
    await db.query('look 1')
    void leaves(works('after the look'))
    await db.query('look 2')
  }
  await db.query('first')
  void leaves(works('one'), changes('other'))
  await db.transaction(async (tx) => {
    await tx.query('update second')
    void leaves(works('from inside'))
  })
  await soon()
  // This one is waited for after all, and leaves something itself.
  await Promise.race([leaves(looks()), new Promise(() => undefined)])
  await db.query('third')
}

async function stopsOf(how: { onlyHolding: boolean; onlyItsOwn: boolean }) {
  const stops: string[] = []
  for (let after = 1; after < 20; after += 1) {
    const [db, begun] = [database(), [] as Promise<void>[]]
    const { at, goOn, ends } = await db.stop(() => request(db, begun), { ...how, after })
    goOn()
    await Promise.all([ends, ...begun])
    if (at === null) return stops
    stops.push(at)
  }
  throw new Error('It never ends')
}

it('stops at each question of the request itself, and at none of the background', async () => {
  const its = { onlyItsOwn: true }
  expect(await stopsOf({ ...its, onlyHolding: false })).toEqual(['first', 'update second', 'look 1', 'look 2', 'third'])
  expect(await stopsOf({ ...its, onlyHolding: true })).toEqual(['update second'])
})

it('stops at those of the background as well where a test wants that', async () => {
  const stops = await stopsOf({ onlyItsOwn: false, onlyHolding: false })
  expect(stops).toEqual(expect.arrayContaining(['first', 'one 1', 'other inside', 'update second']))
})

it('knows what nobody waits for, also when a part of it is waited for inside', async () => {
  const db = database()
  const { at, goOn, ends } = await db.stop(
    async () => {
      const look = db.query('look')
      db.leaves(look)
      const all = Promise.race([look]).then(() => db.query('then'))
      db.leaves(all)
      await db.query('its own')
    },
    { after: 1, onlyHolding: false, onlyItsOwn: true },
  )
  goOn()
  await ends
  expect(at).toBe('its own')
})

it('gives up on a request that asks for ever', async () => {
  const db = database()
  let isOver = false
  const asks = async () => {
    while (!isOver) await db.query('again')
  }
  const { at, goOn, ends } = await db.stop(asks, { after: 200, onlyHolding: false, onlyItsOwn: true })
  expect(at).toBe('again')
  isOver = true
  goOn()
  await ends
})
