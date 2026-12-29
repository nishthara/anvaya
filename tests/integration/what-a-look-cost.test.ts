import { expect, it } from 'vitest'
import { must } from '../support/people'
import { picturePost, safeFamily } from '../support/safety'
import { seePost } from '../support/timelines'
import type { World } from '../support/world'

const spent = async (world: World) =>
  (await world.db.query<{ paise: number }>('select paise from safety_spending order by paise')).rows.map(
    ({ paise }) => paise,
  )

/** The picture and its words are two looks. They count for the one who shared them, and for everybody together. */
it.each([
  ['more than we thought', 131, [262, 262]],
  ['less than we thought', 1, [2, 2]],
  ['what nobody says, so our guess stays', null, [6, 6]],
])('a picture is counted with what it cost: %s', async (_what, cost, counted) => {
  const family = await safeFamily()
  const { world, appa } = family
  await world.settle()
  await world.db.exec('delete from safety_spending')
  world.safety.costs = cost
  const { postId } = await picturePost(family, 'the garden')
  await world.settle()
  must(await seePost(appa.call, postId))
  expect(await spent(world)).toEqual(counted)
})

it('an answer is kept, and paid for once, when the database fails while its cost is noted', async () => {
  const family = await safeFamily()
  const { world, appa } = family
  await world.settle()
  await world.db.exec('delete from safety_spending')
  await world.db.exec(`
    create function no_corrections() returns trigger language plpgsql as $$
      begin if new.paise > old.paise + 50 then raise 'The database is down'; end if; return new; end $$;
    create trigger no_corrections before update on safety_spending for each row execute function no_corrections()`)
  world.safety.costs = 131
  world.safety.asked = []
  const { postId } = await picturePost(family, 'the garden')
  await world.settle()
  must(await seePost(appa.call, postId))
  expect(world.safety.asked.filter(({ kind }) => kind === 'picture')).toHaveLength(1)
  expect(await spent(world), 'our guess').toEqual([6, 6])
  expect(world.problems.splice(0).map(String)).toEqual([
    expect.stringContaining('What a look cost was not noted'),
    expect.stringContaining('What a look cost was not noted'),
  ])
})
