import { expect, it } from 'vitest'
import { must } from '../support/people'
import { askAdmins, takeDown } from '../support/taken-down'
import { changePost, sharePost } from '../support/timelines'
import { realDatabase } from './support/database'
import { meetings } from './support/meetings'
import type { Family, Write } from './support/writes'

const database = realDatabase()
const { meetClosing } = meetings(database)
const run = (text: string, values: unknown[]) => database().pool.query(text, values)

const takesDown: Write = ({ ravi, circle, meerasPostId }) =>
  takeDown(ravi.call, circle, { kind: 'post', id: meerasPostId })
const shares: Write = ({ ravi, circle, postId }) => sharePost(ravi.call, postId, circle)

/** The child's profile was made in another circle, which comes first or last in the order that everybody takes. */
async function hasAnotherHome({ arjun, ravi, childId, postId }: Family, first: string) {
  const home = `${first}${crypto.randomUUID().slice(2)}`
  await run("insert into circle (id, name) values ($1, 'At home')", [home])
  await run(`insert into circle_member (circle_id, person_id, role) values ($1, $2, 'core'), ($1, $3, 'member')`, [
    home,
    arjun.id,
    ravi.id,
  ])
  await run('update child set circle_id = $2 where id = $1', [childId, home])
  await run('delete from post_circle where post_id = $1', [postId])
}

it.each([
  ['takeDown', '00', takesDown],
  ['takeDown', 'ff', takesDown],
  ['sharePost', '00', shares],
  ['sharePost', 'ff', shares],
] as const)(
  '%s and an account that closes never wait for each other, with a home that begins with %s',
  async (_name, first, one) => {
    expect(await meetClosing(one, (family) => hasAnotherHome(family, first))).toEqual([])
  },
)

/** Ravi took it down and reported it, and Meera asks the admins while his account closes. */
it('nor does a question to the admins about what they took down and reported', async () => {
  let down = ''
  const asks: Write = ({ meera }) => askAdmins(meera.call, down)
  const isDown = async (family: Family) => {
    must(await takesDown(family, undefined as never))
    const { rows } = await database().pool.query<{ id: string }>('select id from taken_down where circle_id = $1', [
      family.circle.id,
    ])
    down = rows[0]?.id ?? ''
    await run('update safety_check set reporters = array[$2::uuid] where post_id = $1', [
      family.meerasPostId,
      family.ravi.id,
    ])
  }
  expect(await meetClosing(asks, isDown)).toEqual([])
})

/** Meera looks after the child too, but was never in the circle where the profile was made. Ravi is in both. */
it.each(['00', 'ff'])('nor does a post that is said to be for a child whose home begins with %s', async (first) => {
  const names: Write = ({ meera, meerasPostId, childId }) =>
    changePost(meera.call, meerasPostId, { forChildId: childId })
  const isHersToo = async (family: Family) => {
    await hasAnotherHome(family, first)
    await run('update guardian set agreed_at = now() where child_id = $1', [family.childId])
    await run('insert into child_circle (child_id, circle_id, person_id) values ($1, $2, $3)', [
      family.childId,
      family.circle.id,
      family.meera.id,
    ])
  }
  expect(await meetClosing(names, isHersToo)).toEqual([])
})
