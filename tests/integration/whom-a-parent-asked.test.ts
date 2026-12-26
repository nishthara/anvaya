import type { ChildId, Circle } from '@anvaya/shared'
import { beforeEach, expect, it, vi } from 'vitest'
import { createChildCircles } from '../../web/src/flows/child-circles'
import { leaveCircle, PASSWORD, relativeIn, removeMember, setRole, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import {
  allowChild,
  askParent,
  askWhoseChild,
  becomeParent,
  bothParents,
  circlesOf,
  letsAllSee,
  saysOfAll,
  seeWhoseChild,
  stepBack,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { closeAccount } from '../support/closing'
import { must } from '../support/people'
import { asksWhoseChild } from '../support/world'

/** SPEC 30.25: a parent sees only whom they asked. The other parent reads that somebody was, and never who. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
beforeEach(async () => {
  on = await twoCircles()
  await asksWhoseChild(on.world)
})
const placeOf = async ({ call }: Someone, circle: Circle) =>
  must(await circlesOf(call, on.child.id)).items.find(({ circleId }) => circleId === circle.id)
const isAsked = (names: string[]) => ({
  parentIs: 'asked',
  asked: names.map((name) => ({ name })),
})
/** Meera has asked Suresh in the cousins' circle, and Arjun, who is in it too, has become the other parent since. */
const meeraAsksSuresh = async () => {
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
  must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.suresh))
  await bothParents(on, [on.cousins])
}

it('isn’t said to the other parent in a circle that they were never in', async () => {
  const { world, meera, arjun, child } = on
  const neighbours = must(await startAlone(meera.call, 'Neighbours'))
  const nila = await relativeIn(world, neighbours, 'Nila')
  await bothParents(on, [neighbours])
  must(await askWhoseChild(meera.call, child.id, neighbours, nila))
  expect(await placeOf(meera, neighbours)).toMatchObject(isAsked(['Nila']))
  expect(await placeOf(arjun, neighbours)).toMatchObject(isAsked([]))
  expect(JSON.stringify(await placeOf(arjun, neighbours))).not.toMatch(new RegExp(`Nila|${nila.id}`))
})

it('isn’t said to the other parent in a circle that they are in, not even when they ask the same person', async () => {
  const { meera, arjun, suresh, cousins, child } = on
  await meeraAsksSuresh()
  expect(await placeOf(arjun, cousins)).toMatchObject(isAsked([]))
  const page = createChildCircles(arjun.call, child.id as ChildId)
  await page.open()
  const state = page.now()
  const place = state.show === 'ready' ? state.data.places.find(({ circleId }) => circleId === cousins.id) : null
  page.close()
  expect(place).toMatchObject({ asked: [], mayBeAsked: [{ personId: suresh.id }] })
  // It looks like any first question, also said twice, and it stays one question.
  must(await askWhoseChild(arjun.call, child.id, cousins, suresh))
  must(await askWhoseChild(arjun.call, child.id, cousins, suresh))
  expect(await placeOf(arjun, cousins)).toMatchObject(isAsked(['Suresh']))
  expect(await placeOf(meera, cousins)).toMatchObject(isAsked(['Suresh']))
  expect(must(await seeWhoseChild(suresh.call)).items).toHaveLength(1)
  await saysOfAll(suresh.call, true)
  expect(await placeOf(arjun, cousins)).toMatchObject({ parentIs: 'known' })
})

it('isn’t said any more to a parent who asked and has left', async () => {
  const { meera, arjun, cousins, child } = on
  await meeraAsksSuresh()
  must(await setRole(meera.call, cousins, arjun.id, 'core'))
  must(await leaveCircle(meera.call, cousins))
  must(await allowChild(meera.call, child.id, cousins))
  for (const parent of [meera, arjun]) expect(await placeOf(parent, cousins)).toMatchObject(isAsked([]))
})

it('isn’t said to the other parent who was taken out, though the child is theirs still', async () => {
  const { meera, arjun, suresh, cousins, child } = on
  await bothParents(on, [cousins])
  must(await removeMember(meera.call, cousins, arjun.id))
  must(await allowChild(arjun.call, child.id, cousins))
  expect(await placeOf(arjun, cousins)).toMatchObject({ isAllowed: true })
  must(await askWhoseChild(meera.call, child.id, cousins, suresh))
  expect(await placeOf(meera, cousins)).toMatchObject({ asked: [{ name: 'Suresh' }] })
  expect(await placeOf(arjun, cousins)).toMatchObject({ asked: [] })
})

it('isn’t said by how many can still be asked: each parent asks five, whoever the other has asked', async () => {
  const { world, meera, arjun, suresh, cousins, child } = on
  const comes = async (name: string) => {
    await world.db.query('delete from guess')
    return relativeIn(world, cousins, name)
  }
  const [nila, vikram, devi] = [await comes('Nila'), await comes('Vikram'), await comes('Devi')]
  const [kannan, uma, ravi] = [await comes('Kannan'), await comes('Uma'), await comes('Ravi')]
  const [latha, mani, selvi] = [await comes('Latha'), await comes('Mani'), await comes('Selvi')]
  const [kumar, anbu] = [await comes('Kumar'), await comes('Anbu')]
  must(await allowChild(meera.call, child.id, cousins))
  const asks = async (parent: Someone, whom: Someone[]) => {
    const answers = []
    for (const one of whom) answers.push((await askWhoseChild(parent.call, child.id, cousins, one)).ok)
    return answers
  }
  await letsAllSee(meera.call, child.id)
  expect(await asks(meera, [suresh, nila, vikram, devi, kannan, uma])).toEqual([true, true, true, true, true, false])
  await bothParents(on, [cousins])
  await letsAllSee(arjun.call, child.id)
  // Two whom she asked too. After five, whether she did makes no difference.
  expect(await asks(arjun, [suresh, nila, uma, ravi, mani])).toEqual([true, true, true, true, true])
  expect(await asks(arjun, [vikram, selvi, suresh])).toEqual([false, false, true])
  // In an order that says nothing of who was asked first.
  expect(await placeOf(arjun, cousins)).toMatchObject(isAsked(['Mani', 'Nila', 'Ravi', 'Suresh', 'Uma']))

  // Each new parent would have five more, so there is an end for all of them together.
  must(await stepBack(arjun.call, child.id))
  must(await askParent(meera.call, child.id, latha))
  must(await becomeParent(latha.call, child.id, [cousins]))
  await letsAllSee(latha.call, child.id)
  expect(await asks(latha, [selvi, kumar, anbu, vikram])).toEqual([true, true, false, false])
})

it('stays as it was for one parent when the other, who asked first, closes their account', async () => {
  const { world, meera, arjun, suresh, cousins, child } = on
  await meeraAsksSuresh()
  must(await askWhoseChild(arjun.call, child.id, cousins, suresh))
  await saysOfAll(suresh.call, false)
  must(await setRole(meera.call, cousins, arjun.id, 'core'))
  must(await closeAccount(meera.call, { password: PASSWORD }))
  expect((await world.db.query('select 1 from person where id = $1', [meera.id])).rows).toEqual([])
  must(await allowChild(arjun.call, child.id, cousins))
  expect(await placeOf(arjun, cousins)).toMatchObject(isAsked(['Suresh']))
  // Asked again, it would be the same question still.
  must(await askWhoseChild(arjun.call, child.id, cousins, suresh))
  expect((await world.db.query('select 1 from whose_child')).rows).toHaveLength(1)
})
