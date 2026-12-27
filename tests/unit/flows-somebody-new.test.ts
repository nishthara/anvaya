import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadHome } from '../../web/src/flows/home'
import { createSomebodyNew } from '../../web/src/flows/somebody-new'
import { no, scripted, yes } from '../support/flows'

/** Waits don't take any time here. */
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 })
})
afterEach(() => {
  vi.useRealTimers()
})

const list = (...items: unknown[]) => yes({ items, next: null })
const done = yes({ done: true })
type How = 'invited' | 'waiting' | 'yes' | 'no' | null
const member = (id: string, name: string, confirmed: How = null, callName: string | null = null) => ({
  ...{ id, name, callName, confirmed, role: 'member', joined: true },
})
const FAMILY = { id: 'family', name: 'The family' }
const isNew = (person: string | null, more: object = {}, child = { id: 'k', name: 'Kuttima' }) => ({
  ...{
    id: `${person ?? 'x'} ${child.id}`,
    child,
    circle: FAMILY,
    person: person && { personId: person, name: person },
  },
  ...{ saidYes: false, isLater: false, isUnconfirmed: false, waitsFor: [], ...more },
})
const BUJJI = { id: 'b', name: 'Bujji' }
const ME = member('meera', 'Meera')

const answersOf = (members: object[], newcomers: object[], more: object = {}) => ({
  ...{ seeProfile: yes({ id: 'meera', name: 'Meera' }), seeCircles: list({ ...FAMILY, members: [ME, ...members] }) },
  ...{ seeNewcomers: list(...newcomers), changeRelationship: done, letNewcomerSee: done, keepFromNewcomer: done },
  ...more,
})
const looks = async (members: object[], newcomers: object[], more: object = {}, circleId?: string) => {
  const backend = scripted(answersOf(members, newcomers, more))
  const flow = createSomebodyNew(backend.call, circleId as never, 10_000)
  await flow.open()
  const page = () => {
    const seen = flow.now()
    if (seen.show !== 'ready') throw new Error('It did not open')
    return seen.data
  }
  const answered = () =>
    backend.asked.filter(({ name }) => /^(letN|keepF|changeR)/.test(name)).map(({ name, input }) => [name, input])
  return { ...backend, flow, page, answered, first: () => page().cards[0]?.key ?? '' }
}
const isThem = (isThem: boolean) => ['changeRelationship', { circleId: 'family', personId: 'suresh', isThem }]
const about = (child: string) => ({ childId: child, newcomerId: `suresh ${child}` })

describe('one card for somebody new', () => {
  it.each([
    ['took a kept place, and doesn’t see the child', 'waiting', [isNew('suresh', { isUnconfirmed: true })], true, 1],
    ['took a kept place that the reader invited to', 'invited', [isNew('suresh', { isUnconfirmed: true })], true, 1],
    ['took a kept place, and no child is hidden', 'waiting', [], true, 0],
    ['is new, and doesn’t see the child', null, [isNew('suresh')], false, 1],
  ] as const)('is there when they %s', async (_who, how, newcomers, isKept, count) => {
    const { page } = await looks([member('suresh', 'Suresh', how, 'Mama')], [...newcomers])
    expect(page().cards).toMatchObject([
      { personId: 'suresh', name: 'Mama', circle: FAMILY, isKept, children: Array(count).fill({ name: 'Kuttima' }) },
    ])
  })

  it.each([
    ['whoever was invited by the reader, who has no child to ask about', 'invited', []],
    ['somebody whom nothing is asked about', null, []],
    ['somebody who isn’t them', 'no', [isNew('suresh', { isLater: true })]],
    ['somebody after a "not now"', null, [isNew('suresh', { isLater: true })]],
    ['somebody who waits for the other parent', null, [isNew('suresh', { saidYes: true, waitsFor: [BUJJI] })]],
    ['a circle the reader isn’t in', null, [isNew(null)]],
  ] as const)('isn’t there for %s', async (_who, how, newcomers) => {
    const { page } = await looks([member('suresh', 'Suresh', how)], [...newcomers])
    expect(page().cards).toEqual([])
  })

  it('names all the children, and one yes is for all of them, before it is said that it is them', async () => {
    const unsure = { isUnconfirmed: true }
    const both = [isNew('suresh', unsure), isNew('suresh', unsure, BUJJI)]
    const { flow, page, answers, answered, first } = await looks([member('suresh', 'Suresh', 'waiting')], both)
    answers.seeNewcomers = list(isNew('suresh', { saidYes: true, waitsFor: [{ personId: 'arjun', name: 'Arjun' }] }))
    answers.seeCircles = list({ ...FAMILY, members: [ME, member('suresh', 'Suresh', 'yes')] })
    expect(await flow.answer(first(), 'yes')).toBe(true)
    expect(answered()).toEqual([['letNewcomerSee', about('k')], ['letNewcomerSee', about('b')], isThem(true)])
    expect(page()).toMatchObject({
      cards: [],
      did: { is: 'yes', name: 'Suresh', children: ['Kuttima', 'Bujji'], waitsFor: ['Arjun'] },
    })
  })

  describe('while another parent’s yes is missing', () => {
    const missing = (...names: string[]) => ({
      saidYes: true,
      waitsFor: names.map((name) => ({ personId: name, name })),
    })
    const waits = async () => {
      const there = await looks([member('suresh', 'Suresh')], [isNew('suresh', { isChildKnown: true })])
      there.answers.seeNewcomers = list(isNew('suresh', missing('Arjun', 'Kavya')))
      expect(await there.flow.answer(there.first(), 'yes')).toBe(true)
      expect(there.page().did).toMatchObject({ is: 'yes', waitsFor: ['Arjun', 'Kavya'] })
      return there
    }

    it('says whom it still waits for, and that it is done once both have said yes', async () => {
      const { flow, page, answers } = await waits()
      answers.seeNewcomers = list(isNew('suresh', missing('Kavya')))
      await vi.advanceTimersByTimeAsync(10_000)
      expect(page().did).toMatchObject({ is: 'yes', waitsFor: ['Kavya'], waited: ['Arjun', 'Kavya'] })
      answers.seeNewcomers = list()
      answers.seeCircleChildren = list({ id: 'k', name: 'Kuttima', parents: [] })
      await vi.advanceTimersByTimeAsync(10_000)
      expect(page().did).toMatchObject({ is: 'yes', name: 'Suresh', children: ['Kuttima'], waitsFor: [] })
      flow.close()
    })

    it.each([
      ['they have left', { seeCircles: list({ ...FAMILY, members: [ME] }) }],
      ['the child isn’t allowed there any more', { seeCircleChildren: list() }],
      ['they left and came back, and are new again', { seeNewcomers: list(isNew('suresh')) }],
      ['nobody could say', { seeCircleChildren: no('internal') }],
    ])('says only thanks when %s', async (_why, more) => {
      const { flow, page, answers } = await waits()
      Object.assign(answers, {
        seeNewcomers: list(),
        seeCircleChildren: list({ id: 'k', name: 'Kuttima', parents: [] }),
      })
      Object.assign(answers, more)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(page().did).toMatchObject({ is: 'sent', waitsFor: [] })
      flow.close()
    })

    it('asks by itself only that long', async () => {
      const { flow, answers, times } = await waits()
      Object.assign(answers, {
        seeNewcomers: list(),
        seeCircleChildren: list({ id: 'k', name: 'Kuttima', parents: [] }),
      })
      await vi.advanceTimersByTimeAsync(10_000)
      const before = times('seeNewcomers')
      await vi.advanceTimersByTimeAsync(60_000)
      expect(times('seeNewcomers')).toBe(before)
      flow.close()
    })
  })

  it('says after a yes for which child nobody has said yet whose it is', async () => {
    const both = [isNew('suresh', { isChildKnown: true }), isNew('suresh', { isChildKnown: false }, BUJJI)]
    const { flow, page, first } = await looks([member('suresh', 'Suresh')], both)
    await flow.answer(first(), 'yes')
    expect(page().did).toMatchObject({ children: ['Kuttima', 'Bujji'], notKnown: ['Bujji'] })
  })

  it('"not yet" closes the child first, and only then says that it is them', async () => {
    const unsure = [isNew('suresh', { isUnconfirmed: true })]
    const { flow, answered, first } = await looks([member('suresh', 'Suresh', 'waiting')], unsure)
    await flow.answer(first(), 'only_them')
    expect(answered()).toEqual([['keepFromNewcomer', about('k')], isThem(true)])
  })

  it('is still there when only the first of the two arrived, and then says the second', async () => {
    const unsure = { isUnconfirmed: true }
    const invited = [member('suresh', 'Suresh', 'invited')]
    const { flow, page, answers, answered, first } = await looks(invited, [isNew('suresh', unsure)], {
      changeRelationship: no('offline'),
    })
    answers.seeNewcomers = list(isNew('suresh', { ...unsure, isLater: true }))
    expect(await flow.answer(first(), 'only_them')).toBe(false)
    expect(page()).toMatchObject({ trouble: 'offline', did: null, cards: [{ isKept: true, children: [] }] })
    answers.changeRelationship = done
    expect(await flow.answer(first(), 'only_them')).toBe(true)
    expect(answered().slice(2)).toEqual([isThem(true)])
  })

  it('never says who they are when the answer about the child did not arrive', async () => {
    const unsure = [isNew('suresh', { isUnconfirmed: true })]
    const { flow, answered, first } = await looks([member('suresh', 'Suresh', 'waiting')], unsure, {
      keepFromNewcomer: no('offline'),
    })
    expect(await flow.answer(first(), 'only_them')).toBe(false)
    expect(answered()).toHaveLength(1)
  })

  it('"not them" and "not now" are one answer each', async () => {
    const kept = await looks([member('suresh', 'Suresh', 'waiting')], [isNew('suresh', { isUnconfirmed: true })])
    await kept.flow.answer(kept.first(), 'not_them')
    expect(kept.answered()).toEqual([isThem(false)])
    const later = await looks([member('suresh', 'Suresh')], [isNew('suresh')])
    await later.flow.answer(later.first(), 'not_now')
    expect(later.answered()).toEqual([['keepFromNewcomer', about('k')]])
    expect(later.page().did).toMatchObject({ is: 'not_now' })
  })

  it('takes no second quick tap, meant for the first person, as an answer about the next one', async () => {
    const both = [member('suresh', 'Suresh'), member('ravi', 'Ravi')]
    const { flow, page, answers, answered, first } = await looks(both, [isNew('suresh'), isNew('ravi')])
    answers.seeNewcomers = list(isNew('ravi'))
    const answering = flow.answer(first(), 'yes')
    await vi.waitFor(() => {
      expect(page().cards).toMatchObject([{ personId: 'ravi' }])
    })
    expect(page().isWorking).toBe(true)
    expect(await flow.answer(first(), 'yes')).toBe(false)
    expect(await answering).toBe(true)
    expect(page().isWorking).toBe(false)
    expect(answered()).toEqual([['letNewcomerSee', about('k')]])
  })

  it('looks again when they have left meanwhile', async () => {
    const { flow, page, answers, first } = await looks([member('suresh', 'Suresh')], [isNew('suresh')], {
      letNewcomerSee: no('not_found'),
    })
    answers.seeNewcomers = list()
    expect(await flow.answer(first(), 'yes')).toBe(false)
    expect(page()).toMatchObject({ cards: [], trouble: 'look_again' })
  })

  it('stands on the circle’s page only for that circle, and on the home for each', async () => {
    const members = [member('suresh', 'Suresh')]
    expect((await looks(members, [isNew('suresh')], {}, 'other')).page().cards).toEqual([])
    expect((await looks(members, [isNew('suresh')], {}, 'family')).page().cards).toHaveLength(1)
    const backend = scripted({ ...answersOf(members, [isNew('suresh')]), seeNews: list() })
    expect(await loadHome(backend.call)).toMatchObject({ data: { newPeople: [{ personId: 'suresh' }] } })
    expect(await loadHome(scripted({ ...answersOf(members, []), seeNews: list(), seeNewcomers: no('failed') }).call)) //
      .toMatchObject({ ok: true, data: { newPeople: [] } })
  })
})
