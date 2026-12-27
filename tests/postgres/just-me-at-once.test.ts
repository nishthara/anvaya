import type { Circle } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { leaveCircle, newPerson, PASSWORD, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { closeAccount } from '../support/closing'
import { addToJustMe, inJustMe, mine } from '../support/just-me'
import { must } from '../support/people'
import { deletePost, sharePost, writes } from '../support/timelines'
import { realDatabase } from './support/database'
import { inLine } from './support/in-line'
import { meetings } from './support/meetings'
import { createOutside } from './support/servers'
import type { Outside } from './support/servers'

const database = realDatabase()

describe('at every step of the other', () => {
  const { meetOne, meetClosing } = meetings(database)
  it.each([
    ['addToJustMe', 'leaveCircle'],
    ['leaveCircle', 'addToJustMe'],
    ['addToJustMe', 'closeCircle'],
    ['addStoryToJustMe', 'deleteGatheredStory'],
  ])('%s and %s both end', async (one, other) => {
    expect(await meetOne(one, other)).toEqual([])
  })
  it('sharing a page of the journal and closing the account both end', async () => {
    expect(await meetClosing(({ ravi, circle, myPostId }) => sharePost(ravi.call, myPostId, circle))).toEqual([])
  })
  it('adding and closing the account both end', async () => {
    expect(await meetClosing(({ ravi, meerasPostId }) => addToJustMe(ravi.call, mine('post', meerasPostId)))).toEqual(
      [],
    )
  })
})

describe('whoever comes second counts', () => {
  let outside: Outside
  let arjun: Someone
  let meera: Someone
  let circle: Circle
  let post: string

  beforeEach(async () => {
    await database().pool.query('truncate person, circle cascade')
    outside = createOutside(database())
    const server = outside.startServer()
    arjun = await newPerson(server, 'Arjun')
    meera = await newPerson(server, 'Meera')
    circle = must(await startAlone(arjun.call, 'Raman family'))
    const add = `insert into circle_member (circle_id, person_id, role) values ($1, $2, 'member')`
    await database().pool.query(add, [circle.id, meera.id])
    post = await writes(arjun.call, 'The beach', [circle])
    await outside.settle()
  })
  /** Two that wait for each other are ended by Postgres, and that is reported here. */
  afterEach(async () => {
    await outside.settle()
    expect(outside.problems).toEqual([])
  })
  const rows = async () => (await database().pool.query('select 1 from just_me')).rowCount
  const adds = () => addToJustMe(meera.call, mine('post', post))

  it.each(['adding', 'leaving'])('leaving the circle, with %s first', async (first) => {
    const added: Awaited<ReturnType<typeof adds>>[] = []
    const both = [
      async () => added.push(await adds()),
      async () => must(await leaveCircle(meera.call, circle)),
    ] as const
    await inLine(database(), { table: 'circle', id: circle.id }, ...(first === 'adding' ? both : both.toReversed()))
    expect([added[0]?.ok, await rows()]).toEqual(first === 'adding' ? [true, 1] : [false, 0])
    expect(await inJustMe(meera.call)).toEqual([])
  })

  it.each(['adding', 'deleting'])('deleting the post, with %s first', async (first) => {
    const both = [adds, async () => must(await deletePost(arjun.call, post))] as const
    await inLine(database(), { table: 'post', id: post }, ...(first === 'adding' ? both : both.toReversed()))
    expect(await rows()).toBe(0)
  })

  it.each(['sharing', 'closing'])('closing the account, with %s first', async (first) => {
    const page = await writes(meera.call, 'My journal')
    const both = [
      () => sharePost(meera.call, page, circle),
      async () => must(await closeAccount(meera.call, { password: PASSWORD })),
    ] as const
    await inLine(database(), { table: 'circle', id: circle.id }, ...(first === 'sharing' ? both : both.toReversed()))
    expect(await rows()).toBe(0)
  })
})
