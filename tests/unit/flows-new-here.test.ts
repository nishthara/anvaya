import { describe, expect, it } from 'vitest'
import { loadHome } from '../../web/src/flows/home'
import { createNewHere } from '../../web/src/flows/new-here'
import { no, scripted, yes } from '../support/flows'

const list = (...items: unknown[]) => yes({ items, next: null })
const done = yes({ done: true })
const MEERA = { personId: 'meera', name: 'Meera' }
const RAVI = { personId: 'ravi', name: 'Ravi' }
const isNew = (id: string, more: object = {}) => ({
  ...{ id, child: { id: 'k', name: 'Kuttima' }, circle: { id: 'family', name: 'The family' }, person: RAVI },
  ...{ saidYes: false, isLater: false, isUnconfirmed: false, waitsFor: [], ...more },
})
const ALL = [
  isNew('one'),
  isNew('later', { isLater: true }),
  isNew('said', { saidYes: true, waitsFor: [MEERA] }),
  isNew('who', { isUnconfirmed: true }),
  isNew('away', { person: null, waitsFor: [MEERA] }),
  isNew('other', { child: { id: 'b', name: 'Bujji' } }),
]
const looks = async (answers: object = {}, childId?: string) => {
  const backend = scripted({ seeNewcomers: list(...ALL), ...answers })
  const flow = createNewHere(backend.call, childId as never)
  await flow.open()
  return { ...backend, flow }
}
const ids = (some: { id: string }[]) => some.map(({ id }) => id)

describe('who is new in a circle of a child', () => {
  it('asks only what can be answered now, and keeps the others apart', async () => {
    const { flow } = await looks()
    const seen = flow.now()
    if (seen.show !== 'ready') throw new Error('It did not open')
    expect(ids(seen.data.asks)).toEqual(['one', 'other'])
    expect(ids(seen.data.others)).toEqual(['later', 'said', 'who', 'away'])
  })

  it('is about one child on that child’s page', async () => {
    const { flow } = await looks({}, 'b')
    expect(flow.now()).toMatchObject({ data: { asks: [{ id: 'other' }], others: [] } })
  })

  it('takes one yes, and one "not now"', async () => {
    const { flow, asked, answers } = await looks({ letNewcomerSee: done, keepFromNewcomer: done })
    answers.seeNewcomers = list(isNew('one', { isLater: true }))
    expect(await flow.notNow('one' as never)).toBe(true)
    expect(asked).toContainEqual({ name: 'keepFromNewcomer', input: { childId: 'k', newcomerId: 'one' } })
    expect(flow.now()).toMatchObject({
      data: { asks: [], others: [{ id: 'one' }], did: { is: 'later', about: { person: RAVI } } },
    })
    answers.seeNewcomers = list(isNew('one', { saidYes: true, waitsFor: [MEERA] }))
    expect(await flow.letSee('one' as never)).toBe(true)
    expect(flow.now()).toMatchObject({ data: { did: { is: 'yes', waitsFor: [MEERA] } } })
    answers.seeNewcomers = list()
    expect(await flow.letSee('one' as never)).toBe(true)
    expect(asked).toContainEqual({ name: 'letNewcomerSee', input: { childId: 'k', newcomerId: 'one' } })
    expect(flow.now()).toMatchObject({
      data: { asks: [], others: [], did: { is: 'yes', waitsFor: [] }, trouble: null },
    })
  })

  it('sends nothing for somebody whom the other parent decides about', async () => {
    const { flow, times } = await looks({ letNewcomerSee: done })
    expect(await flow.letSee('away' as never)).toBe(false)
    expect(times('letNewcomerSee')).toBe(0)
  })

  it('looks again when they have left meanwhile', async () => {
    const { flow, answers } = await looks({ letNewcomerSee: no('not_found') })
    answers.seeNewcomers = list()
    expect(await flow.letSee('one' as never)).toBe(false)
    expect(flow.now()).toMatchObject({ data: { asks: [], trouble: 'look_again', did: null } })
  })

  it('stands on the home too, only what they are asked', async () => {
    const people = { seeProfile: yes({ id: 'meera' }), seeCircles: list(), seeNews: list() }
    expect(await loadHome(scripted({ ...people, seeNewcomers: list(...ALL) }).call)).toMatchObject({
      data: { newcomers: [{ id: 'one' }, { id: 'other' }] },
    })
    expect(await loadHome(scripted(people).call)).toMatchObject({ ok: true, data: { newcomers: [] } })
  })
})
