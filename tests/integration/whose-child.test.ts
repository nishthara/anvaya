import { beforeEach, describe, expect, it, vi } from 'vitest'
import { leaveCircle, relativeIn, setRole, startAlone } from '../support/circles'
import type { Someone } from '../support/circles'
import { asks } from '../support/gatherings'
import { seeLetter, seeLetters, sendLetter } from '../support/letters'
import {
  allowChild,
  answerWhoseChild,
  askWhoseChild,
  becomeParent,
  askParent,
  childrenIn,
  circlesOf,
  keepChildOut,
  letsAllSee,
  parentRequests,
  saysOfAll,
  seeWhoseChild,
  stepBack,
  twoCircles,
} from '../support/parents'
import type { TwoCircles } from '../support/parents'
import { must } from '../support/people'
import { block, NOT_FOUND } from '../support/safety'
import { childs, setMyTag, tagSeen } from '../support/tags'
import { seePost, seesIn, writes } from '../support/timelines'
import { asksWhoseChild } from '../support/world'

/** SPEC 30.23 to 30.26: somebody else in the circle says that it is really their child, before others see the child there. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

let on: TwoCircles
/** Meera has said yes to the cousins' circle. Arjun and Suresh are in it. */
beforeEach(async () => {
  on = await twoCircles()
  await asksWhoseChild(on.world)
  must(await allowChild(on.meera.call, on.child.id, on.cousins))
})

const namesFor = async ({ call }: Someone, circle = on.cousins) =>
  must(await childrenIn(call, circle)).items.map(({ name }) => name)
const placeIn = async (circle = on.cousins) =>
  must(await circlesOf(on.meera.call, on.child.id)).items.find(({ circleId }) => circleId === circle.id)
const asksSuresh = async () => must(await askWhoseChild(on.meera.call, on.child.id, on.cousins, on.suresh))
const forHer = () => ({ forChildId: on.child.id })

describe('a child whose parent nobody else has confirmed', () => {
  it('is seen in that circle by the parents alone, with all that was made for them', async () => {
    const { meera, arjun, suresh, cousins, child, world } = on
    const post = await writes(meera.call, 'Her first step', [cousins], forHer())
    const to = { to: 'everyone' as const, text: 'From her', ...forHer() }
    const letter = must(await sendLetter(meera.call, cousins, { ...to, sendAs: 'now' })).id
    // To one of them alone nothing goes at all, and she hears why.
    const notYet = { ok: false, error: 'child_not_allowed_here' }
    const toHim = { ...to, to: { personId: suresh.id }, sendAs: 'now' as const }
    expect(await sendLetter(meera.call, cousins, toHim)).toEqual(notYet)
    expect(await asks(meera.call, cousins, suresh, 'Which swing was it?', forHer())).toEqual(notYet)
    must(await setMyTag(meera.call, cousins, childs(child.id, 'mum')))
    await world.settle()
    expect(await namesFor(meera)).toEqual(['Bujji'])
    expect(await seePost(meera.call, post)).toMatchObject({ ok: true })
    for (const other of [arjun, suresh]) {
      expect(await namesFor(other)).toEqual([])
      expect(await seePost(other.call, post)).toEqual(NOT_FOUND)
      expect(await seesIn(other.call, cousins)).toEqual([])
      expect(await tagSeen(other.call, cousins, meera.id)).toBe('mum')
    }
    expect(await seeLetter(suresh.call, letter)).toEqual(NOT_FOUND)
    expect(JSON.stringify(must(await seeLetters(suresh.call)))).not.toContain('Bujji')
  })

  it('is seen there by everybody once one of them has said yes, and nowhere else', async () => {
    const { meera, arjun, suresh, appa, cousins, circle, child, world } = on
    must(await allowChild(meera.call, child.id, circle))
    const post = await writes(meera.call, 'Her first step', [cousins, circle], forHer())
    await asksSuresh()
    expect(await namesFor(suresh)).toEqual([])
    const { items } = must(await seeWhoseChild(suresh.call))
    expect(items).toEqual([
      {
        id: expect.any(String) as string,
        child: 'Bujji',
        circle: { id: cousins.id, name: 'Cousins' },
        askedBy: { personId: meera.id, name: 'Meera' },
      },
    ])
    expect(JSON.stringify(items)).not.toContain(child.id)
    await saysOfAll(suresh.call, true)
    await world.settle()
    expect(must(await seeWhoseChild(suresh.call)).items).toEqual([])
    for (const other of [arjun, suresh]) {
      expect(await namesFor(other)).toEqual(['Bujji'])
      expect(await seePost(other.call, post)).toMatchObject({ data: { forChild: { name: 'Bujji' } } })
    }
    expect(await namesFor(appa, circle)).toEqual([])
    expect(await seePost(appa.call, post)).toEqual(NOT_FOUND)
  })

  it('needs nobody while only the parents are there, and says so once a third comes', async () => {
    const { meera, arjun, child, world } = on
    const ours = must(await startAlone(meera.call, 'Just us'))
    must(await allowChild(meera.call, child.id, ours))
    expect(await placeIn(ours)).toMatchObject({ parentIs: 'nobody_to_ask', asked: [] })
    const nila = await relativeIn(world, ours, 'Nila')
    // They would read the nickname, so the parents have to show them the child first.
    expect(await placeIn(ours)).toMatchObject({ parentIs: 'nobody_to_ask' })
    expect(await askWhoseChild(meera.call, child.id, ours, nila)).toEqual(NOT_FOUND)
    await letsAllSee(meera.call, child.id)
    expect(await placeIn(ours)).toMatchObject({ parentIs: 'to_ask' })
    expect(await namesFor(nila, ours)).toEqual([])
    expect(await namesFor(arjun)).toEqual([])
  })
})

describe('what a parent reads', () => {
  it('is whom they asked, and never what somebody said', async () => {
    const { arjun, meera, suresh, cousins, child } = on
    expect(await placeIn()).toMatchObject({ isAllowed: true, parentIs: 'to_ask', asked: [] })
    await asksSuresh()
    const waiting = await placeIn()
    expect(waiting).toMatchObject({ parentIs: 'asked', asked: [{ personId: suresh.id, name: 'Suresh' }] })
    await saysOfAll(suresh.call, false)
    expect(await placeIn()).toEqual(waiting)
    // Somebody else's yes ends no no.
    must(await askWhoseChild(meera.call, child.id, cousins, arjun))
    await saysOfAll(arjun.call, true)
    expect(await placeIn()).toMatchObject({ parentIs: 'asked' })
    expect(await namesFor(arjun)).toEqual([])
  })

  it('gives the one who answers the same answer for a yes and a no, also said twice', async () => {
    const { suresh } = on
    await asksSuresh()
    const [question] = must(await seeWhoseChild(suresh.call)).items
    const id = question?.id ?? ''
    const no = await answerWhoseChild(suresh.call, id, false)
    expect(await answerWhoseChild(suresh.call, id, true)).toEqual(no)
    expect(await namesFor(suresh)).toEqual([])
  })

  it('stays so when they take the child out and say yes again', async () => {
    const { meera, suresh, cousins, child } = on
    await asksSuresh()
    await saysOfAll(suresh.call, false)
    must(await keepChildOut(meera.call, child.id, cousins))
    must(await allowChild(meera.call, child.id, cousins))
    must(await askWhoseChild(meera.call, child.id, cousins, on.arjun))
    await saysOfAll(on.arjun.call, true)
    expect(await namesFor(suresh)).toEqual([])
  })
})

describe('who can be asked', () => {
  it('is only a grown-up of that circle who has an account, and who looks after the child with nobody', async () => {
    const { world, meera, arjun, suresh, appa, circle, cousins, child } = on
    const ask = (who: Pick<Someone, 'id'>, where = cousins) => askWhoseChild(meera.call, child.id, where, who)
    expect(await ask(meera)).toEqual(NOT_FOUND)
    expect(await ask(appa)).toEqual(NOT_FOUND)
    expect(await askWhoseChild(arjun.call, child.id, cousins, suresh)).toEqual(NOT_FOUND)
    expect(await ask(suresh, circle)).toEqual({ ok: false, error: 'child_not_allowed_here' })
    const about = { circleId: cousins.id, name: 'Kamala', callName: 'Paati', language: 'ta-IN' }
    const paati = must(await meera.call('addMember', about as never))
    await letsAllSee(meera.call, child.id)
    expect(await ask(paati)).toEqual({ ok: false, error: 'must_join_first' })
    // Also when they only were asked, or have stepped back since.
    must(await askParent(meera.call, child.id, arjun))
    expect(await ask(arjun)).toEqual(NOT_FOUND)
    must(await becomeParent(arjun.call, child.id, [cousins]))
    must(await stepBack(arjun.call, child.id))
    expect(await ask(arjun)).toEqual(NOT_FOUND)
    await world.settle()
  })

  it('is asked once, and at most five in one circle', async () => {
    const { world, meera, cousins, child } = on
    await asksSuresh()
    await asksSuresh()
    const more: Someone[] = []
    for (const name of ['Nila', 'Vikram', 'Devi', 'Kannan']) more.push(await relativeIn(world, cousins, name))
    const last = await relativeIn(world, cousins, 'Uma')
    await letsAllSee(meera.call, child.id)
    for (const one of more) must(await askWhoseChild(meera.call, child.id, cousins, one))
    expect(await askWhoseChild(meera.call, child.id, cousins, last)).toEqual({ ok: false, error: 'too_many_tries' })
    expect((await placeIn())?.asked).toHaveLength(5)
  })

  it('hears nothing from somebody they blocked, and nobody says so', async () => {
    must(await block(on.suresh.call, on.meera))
    await asksSuresh()
    expect(must(await seeWhoseChild(on.suresh.call)).items).toEqual([])
    expect(await placeIn()).toMatchObject({ parentIs: 'asked' })
  })

  it.each([
    [
      'the parent has left',
      async () => {
        must(await setRole(on.meera.call, on.cousins, on.arjun.id, 'core'))
        return leaveCircle(on.meera.call, on.cousins)
      },
    ],
    ['they have left', () => leaveCircle(on.suresh.call, on.cousins)],
    ['the child is taken out', () => keepChildOut(on.meera.call, on.child.id, on.cousins)],
  ])('can’t answer any more once %s', async (_when, goes) => {
    const { suresh } = on
    await asksSuresh()
    const [question] = must(await seeWhoseChild(suresh.call)).items
    must(await goes())
    expect(must(await seeWhoseChild(suresh.call)).items).toEqual([])
    expect(await answerWhoseChild(suresh.call, question?.id ?? '', true)).toEqual(NOT_FOUND)
  })

  it('answers only their own', async () => {
    const { arjun, suresh, meera } = on
    await asksSuresh()
    const [question] = must(await seeWhoseChild(suresh.call)).items
    for (const other of [arjun, meera]) {
      expect(await answerWhoseChild(other.call, question?.id ?? '', true)).toEqual(NOT_FOUND)
    }
    expect(must(await parentRequests(suresh.call)).items).toEqual([])
  })
})
