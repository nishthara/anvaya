import type { Circle } from '@anvaya/shared'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { Call, Result } from '../../web/src/api/client'
import { createChild, removeChild } from '../support/children'
import { newPerson, PASSWORD, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { bringBack, closeAccount, closeCircle, goesForGood } from '../support/closing'
import {
  allowChild,
  answerWhoseChild,
  askParent,
  askWhoseChild,
  becomeParent,
  BUJJI,
  childrenIn,
  circlesOf,
  decideDoubt,
  keepChildOut,
  seeDoubts,
  seeWhoseChild,
} from '../support/parents'
import { must } from '../support/people'
import { startAdmin } from '../support/safety'
import { ASKS_WHOSE_CHILD } from '../support/whose-child'
import { realDatabase } from './support/database'
import { inLine } from './support/in-line'
import { createOutside } from './support/servers'
import type { Outside, Server } from './support/servers'

/** SPEC 30.23 to 30.26: the circle, or somebody in it, goes at the moment when somebody says whose child it is or decides. */
const database = realDatabase()
type Change = () => Promise<Result<unknown>>
let outside: Outside
let server: Server
let admin: Call
let arjun: Someone
let meera: Someone
let appa: Someone
let nila: Someone
let circle: Circle
let childId: string
let doubt: Awaited<ReturnType<typeof onlyDoubt>>

const onlyDoubt = async () => {
  const found = must(await seeDoubts(admin)).items[0]
  if (!found) throw new Error('No admin has anything to decide')
  return found
}
const asksFor = async (one: Someone) => {
  must(await askWhoseChild(meera.call, childId, circle, one))
  return must(await seeWhoseChild(one.call)).items[0]?.id ?? ''
}
const old = () => database().pool.query(`update child_asked set asked_at = asked_at - interval '7 days'`)
let question = ''

/** Appa has said no, an admin knows of it, and Arjun is asked too. */
beforeEach(async () => {
  await database().pool.query('truncate person, circle, child_doubt, guess, storage_pair cascade')
  await database().pool.query(ASKS_WHOSE_CHILD)
  outside = createOutside(database())
  const first = outside.startServer({ newAccountsDailyMax: 10_000 })
  arjun = await newPerson(first, 'Arjun')
  meera = await newPerson(first, 'Meera')
  appa = await newPerson(first, 'Raman')
  nila = await newPerson(first, 'Nila')
  const lakshmi = await newPerson(first, 'Lakshmi')
  server = outside.startServer({ admins: [lakshmi.id] })
  admin = server.browser()
  must(await admin('signIn', { email: 'lakshmi@example.com', password: PASSWORD }))
  must(await startAdmin(admin))
  circle = must(await startAlone(meera.call, 'Raman family'))
  const add = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'core')`
  for (const { id } of [arjun, appa, nila]) await database().pool.query(add, [circle.id, id])
  childId = must(await createChild(meera.call, circle, BUJJI)).id
  must(await allowChild(meera.call, childId, circle))
  must(await answerWhoseChild(appa.call, await asksFor(appa), false))
  question = await asksFor(arjun)
  await old()
  await server.tick()
  doubt = await onlyDoubt()
})
/** Two that wait for each other are ended by Postgres, and that is reported here. */
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})

const nothing = { ok: true, data: null } as const
const GOES: Record<string, Change> = {
  'the circle is closed': () => closeCircle(meera.call, circle, circle.name, { password: PASSWORD }),
  'the parent closes their account': () => closeAccount(meera.call, { password: PASSWORD }),
  'whoever is asked closes their account': () => closeAccount(arjun.call, { password: PASSWORD }),
  'whoever said no closes their account': () => closeAccount(appa.call, { password: PASSWORD }),
  'the profile is removed': () => removeChild(meera.call, childId),
  'the child is taken out': () => keepChildOut(meera.call, childId, circle),
}
const SAYS: Record<string, Change> = {
  'somebody says yes': () => answerWhoseChild(arjun.call, question, true),
  'somebody says no': () => answerWhoseChild(arjun.call, question, false),
  'an admin lets it through': () => decideDoubt(admin, doubt, 'open'),
  'an admin keeps it closed': () => decideDoubt(admin, doubt, 'closed'),
  'the minute looks': async () => {
    await server.tick()
    return nothing
  },
}
const each = Object.keys(GOES).flatMap((goes) =>
  Object.keys(SAYS).flatMap((says) => [true, false].map((isFirst) => [goes, says, isFirst] as const)),
)

/** Both at the same moment, and in this order where they have to wait for each other. */
async function atOnce(goes: string, says: string, isFirst: boolean) {
  const answers: Record<string, Result<unknown>> = {}
  const both = [goes, says].map((which) => async () => {
    const change = GOES[which] ?? SAYS[which]
    if (change) answers[which] = await change()
  })
  const inOrder = isFirst ? both : both.toReversed()
  if (says === 'the minute looks') {
    await database().pool.query(`update child_doubt set is_told = false where child_id = $1`, [childId])
    // It needn't wait for anything.
    await Promise.all(inOrder.map((one) => one()))
  } else {
    // Whoever was asked holds nothing of the child, so there the two meet at the circle.
    const line = goes.startsWith('who') ? { table: 'circle', id: circle.id } : { table: 'child', id: childId }
    await inLine(database(), line, ...inOrder)
  }
  await outside.settle()
  return { gone: answers[goes], said: answers[says] }
}

it.each(each)('%s as %s, first: %s', async (goes, says, isFirst) => {
  const { gone, said } = await atOnce(goes, says, isFirst)
  expect(gone).toMatchObject({ ok: true })
  if (!said?.ok) expect(['not_found', 'look_again', 'sign_in_required']).toContain(said?.error)
  const isClosed = goes === 'the circle is closed'
  // While it can still come back, nobody has to decide.
  if (isClosed) expect(must(await seeDoubts(admin)).items).toEqual([])
  const seen = await childrenIn(nila.call, circle)
  // The child stays there only where somebody else goes, and others see them once an admin has let it through.
  const isThere = goes.startsWith('who') && says === 'an admin lets it through' && said?.ok
  expect(seen.ok ? seen.data.items.map(({ name }) => name) : []).toEqual(isThere ? [BUJJI.name] : [])
})

it.each(Object.keys(SAYS))('the circle goes for good as %s, and nothing of it stays', async (says) => {
  must(await closeCircle(meera.call, circle, circle.name, { password: PASSWORD }))
  await outside.settle()
  const world = {
    db: { query: (sql: string) => database().pool.query(sql) },
    cleanUp: () => server.cleanUp(),
    settle: () => outside.settle(),
  }
  await Promise.all([goesForGood(world), SAYS[says]?.()])
  await outside.settle()
  for (const table of ['whose_child', 'child_known', 'child_asked', 'child_doubt'])
    expect((await database().pool.query(`select 1 from ${table}`)).rows).toEqual([])
})

it('a closed circle comes back: what was asked and said waits as before', async () => {
  must(await closeCircle(meera.call, circle, circle.name, { password: PASSWORD }))
  expect(must(await seeDoubts(admin)).items).toEqual([])
  expect(await decideDoubt(admin, doubt, 'open')).toMatchObject({ error: 'not_found' })
  expect(await answerWhoseChild(arjun.call, question, true)).toMatchObject({ error: 'not_found' })
  must(await bringBack(meera.call, circle))
  must(await allowChild(meera.call, childId, circle))
  expect(must(await childrenIn(nila.call, circle)).items).toEqual([])
  expect(must(await seeDoubts(admin)).items).toHaveLength(1)
})

/** Whom one was asked about stays when a yes is taken back, so the circle holds up neither of the two. */
it.each([true, false])('whoever was asked in two circles closes as the profile goes, first: %s', async (isFirst) => {
  const other = must(await startAlone(meera.call, 'Another'))
  await database().pool.query(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'core')`, [
    other.id,
    arjun.id,
  ])
  must(await allowChild(meera.call, childId, other))
  must(await askWhoseChild(meera.call, childId, other, arjun))
  for (const one of [circle, other]) must(await keepChildOut(meera.call, childId, one))
  const both = [
    async () => must(await closeAccount(arjun.call, { password: PASSWORD })),
    async () => must(await removeChild(meera.call, childId)),
  ]
  await Promise.all((isFirst ? both : both.toReversed()).map((one) => one()))
  expect((await database().pool.query('select 1 from whose_child')).rows).toEqual([])
})

/** Both ask the same person at once, and the first stays the one whom it is about. */
it('both parents ask the same person at the same moment: one question, about the first, and both read whom', async () => {
  must(await askParent(meera.call, childId, arjun))
  must(await becomeParent(arjun.call, childId, [circle]))
  const asks = (by: Someone) => async () => must(await askWhoseChild(by.call, childId, circle, nila))
  await inLine(database(), { table: 'child', id: childId }, asks(arjun), asks(meera), asks(meera), asks(arjun))
  const { rows } = await database().pool.query('select asked_by as "by" from whose_child where person_id = $1', [
    nila.id,
  ])
  expect(rows).toEqual([{ by: [arjun.id, meera.id] }])
  expect(must(await seeWhoseChild(nila.call)).items).toMatchObject([{ askedBy: { personId: arjun.id } }])
  for (const parent of [arjun, meera]) {
    const place = must(await circlesOf(parent.call, childId)).items.find(({ circleId }) => circleId === circle.id)
    expect(place?.asked.map(({ personId }) => personId)).toContain(nila.id)
  }
})
