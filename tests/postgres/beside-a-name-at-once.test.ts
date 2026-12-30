import type { Circle } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newPerson, PASSWORD, startAlone, updateProfile } from '../support/circles'
import type { Someone } from '../support/circles'
import { must } from '../support/people'
import { decide, lookAt, onlyCase, report, startAdmin } from '../support/safety'
import { realDatabase } from './support/database'
import { inLine } from './support/in-line'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'

/** SPEC 22.8, while a city beside a name changes, and somebody reports the name or an admin answers at the same moment. */
const database = realDatabase()
const NAME = 'I will find you'
const HOME = { name: NAME, language: 'en-IN', timeZone: null } as const
let outside: Outside
let arjun: Someone
let meera: Someone
let admin: Someone['call']

beforeEach(async () => {
  await database().pool.query('truncate person, circle, admin_case, guess cascade')
  outside = createOutside(database())
  const server = outside.startServer()
  arjun = await newPerson(server, 'Arjun')
  meera = await newPerson(server, 'Meera')
  const circle: Circle = must(await startAlone(meera.call, 'Raman family'))
  const add = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`
  await database().pool.query(add, [circle.id, arjun.id])
  const { id } = await newPerson(server, 'Lakshmi')
  admin = outside.startServer({ admins: [id] }).browser()
  must(await admin('signIn', { email: 'lakshmi@example.com', password: PASSWORD }))
  must(await startAdmin(admin))
  must(await updateProfile(arjun.call, { ...HOME, city: { name: 'Pune', country: 'IN' } }))
  await outside.settle()
})
/** Two that wait for each other are ended by Postgres, and that is reported here. */
afterEach(async () => {
  await outside.settle()
  expect(outside.problems).toEqual([])
})

const what = () => ({ kind: 'person', id: arjun.id }) as const
const DELHI = { name: 'Delhi', country: 'IN' }
const changes = (city: object | null) => async () => {
  must(await updateProfile(arjun.call, { ...HOME, city }))
}
const says = async (one: Someone) => {
  must(await report(one.call, what(), 'threats'))
}
const inTurn = (isFirst: boolean, does: () => Promise<void>, goes: () => Promise<void>) =>
  inLine(
    database(),
    { table: 'person', id: arjun.id },
    ...((isFirst ? [does, goes] : [goes, does]) as [typeof goes, typeof goes]),
  )

describe.each([null, DELHI])('while the city turns into %j', (city) => {
  it.each([true, false])('what is said of the name is there for an admin, said first: %s', async (isFirst) => {
    await inTurn(isFirst, () => says(meera), changes(city))
    await outside.settle()
    const one = await onlyCase(admin)
    expect(one).toMatchObject({ about: 'threats', othersCanSee: true })
    expect(must(await lookAt(admin, one.id)).words).toContain(NAME)
  })

  it.each([true, false])('a no closes the name, or the admin has to look again, said first: %s', async (isFirst) => {
    await says(meera)
    await outside.settle()
    const { id } = await onlyCase(admin)
    const isAnswered: boolean[] = []
    const answers = async () => {
      isAnswered.push((await decide(admin, id, 'closed')).ok)
    }
    await inTurn(isFirst, answers, changes(city))
    await outside.settle()
    if (!isAnswered.includes(true)) {
      await onlyCase(admin)
      must(await decide(admin, id, 'closed'))
      await outside.settle()
    }
    const { rows } = await database().pool.query('select name from person where id = $1', [arjun.id])
    expect(rows).toEqual([{ name: '?' }])
  })
})
