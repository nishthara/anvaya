import { describe, expect, it } from 'vitest'
import { asOpened, goneFrom, hasCome, inPlace } from '../../web-grey/src/as-opened'
import type { AtHome } from '../../web-grey/src/as-opened'

const thing = (key: string, about = 'Arjun') => ({ is: 'shared', key, entry: { from: { name: about } } })
const circle = (id: string, more: object = {}) => ({
  id,
  name: id,
  pinned: null,
  lastArrivedAt: null,
  hasNew: false,
  ...more,
})
interface There {
  things?: object[]
  circles?: object[]
  envelopes?: object[]
  people?: object[]
  me?: object
}
function atHome({ things = [], circles = [circle('family')], envelopes = [], people = [], me }: There) {
  const [first = null, ...others] = things
  const whatsNew = {
    first,
    others: others.slice(0, 3),
    all: things,

    isMore: others.length > 3,
    isNothing: !first,
  }
  return {
    home: { me: { name: 'Kamala', ...me }, circles, envelopes, whatsNew, sentOnTheWay: 0 },
    people,
  } as unknown as AtHome
}

describe('home while it is open', () => {
  const opened = atHome({ things: [thing('post')] })

  it('says when anything has come, wherever it would stand', () => {
    expect(hasCome(opened, atHome({ things: [thing('post')] }))).toBe(false)
    const post = { things: [thing('post')] }
    const came: There[] = [
      { things: [thing('letter'), thing('post')] },
      { ...post, circles: [circle('family'), circle('cousins')] },
      { ...post, envelopes: [{ id: 'envelope' }] },
      { ...post, people: [{ key: 'family appa' }] },
      { ...post, me: { openedAgainAt: '2026-12-27T01:00:00.000Z' } },
    ]
    for (const one of came) expect(hasCome(opened, atHome(one))).toBe(true)
  })

  it('says it only once what has come can be shown', () => {
    const family = [circle('family', { hasNew: true })]
    const isNew = atHome({ things: [thing('post')], circles: family })
    expect(hasCome(opened, isNew)).toBe(false)
    expect(hasCome(opened, atHome({ things: [thing('letter'), thing('post')], circles: family }))).toBe(true)
  })

  it('says nothing when something goes, nor when a fifth thing moves up into sight', () => {
    expect(hasCome(opened, atHome({}))).toBe(false)
    const five = ['a', 'b', 'c', 'd', 'e'].map((key) => thing(key))
    expect(hasCome(atHome({ things: five }), atHome({ things: five.slice(1) }))).toBe(false)
  })

  it('keeps everything in its place, with today’s names', () => {
    const now = atHome({
      things: [thing('letter'), thing('post', 'Arjun Raman')],
      circles: [circle('cousins'), circle('family', { name: 'The Ramans', pinned: 1, hasNew: true })],
    })
    const { circles, whatsNew } = asOpened(opened, now)
    expect(circles).toEqual([circle('family', { name: 'The Ramans' })])
    expect(whatsNew).toMatchObject({ first: thing('post', 'Arjun Raman'), others: [] })
  })

  it('leaves only the place of what isn’t there any more', () => {
    const [post] = opened.home.whatsNew.all
    if (!post) throw new Error('There is one')
    expect(goneFrom(atHome({})).thing(post)).toBe(true)
    expect(goneFrom(opened).thing(post)).toBe(false)
    expect(goneFrom(atHome({ circles: [] })).other('family')).toBe(true)
    expect(goneFrom(opened).other('family')).toBe(false)
  })
})

describe('everything new while it is open', () => {
  type Things = Parameters<typeof inPlace>[0]
  const at = (...hours: number[]) =>
    hours.map((hour) => ({ ...thing(String(hour)), at: `2026-12-26T0${String(hour)}:00:00.000Z` })) as unknown as Things
  const keys = ({ shown }: ReturnType<typeof inPlace>) => shown.map(({ key }) => key)

  it('keeps what comes meanwhile back, on top or in between', () => {
    for (const now of [at(9, 7, 5), at(7, 6, 5)]) {
      const found = inPlace(at(7, 5), now)
      expect([keys(found), found.hasCome]).toEqual([['7', '5'], true])
    }
    expect(inPlace([], at(9))).toEqual({ shown: [], hasCome: true })
  })

  it('puts older ones below, and keeps the place of what has gone', () => {
    const found = inPlace(at(7, 5), at(7, 4, 3))
    expect([keys(found), found.hasCome]).toEqual([['7', '5', '4', '3'], false])
  })
})
