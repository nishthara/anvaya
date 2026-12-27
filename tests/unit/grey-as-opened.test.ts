import { describe, expect, it } from 'vitest'
import { asOpened, goneFrom, hasCome } from '../../web-grey/src/as-opened'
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
  isAll?: boolean
  circles?: object[]
  envelopes?: object[]
  people?: object[]
  me?: object
}
function atHome({ things = [], isAll = true, circles = [circle('family')], envelopes = [], people = [], me }: There) {
  const [first = null, ...others] = things
  const whatsNew = {
    first,
    others: others.slice(0, 3),
    all: things,
    isAll,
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
      { ...post, circles: [circle('family', { hasNew: true })] },
      { ...post, envelopes: [{ id: 'envelope' }] },
      { ...post, people: [{ key: 'family appa' }] },
      { ...post, me: { openedAgainAt: '2026-12-27T01:00:00.000Z' } },
    ]
    for (const one of came) expect(hasCome(opened, atHome(one))).toBe(true)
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

  it('leaves only the place of what isn’t there any more, once that is sure', () => {
    const [post] = opened.home.whatsNew.all
    if (!post) throw new Error('There is one')
    expect(goneFrom(atHome({})).thing(post)).toBe(true)
    expect(goneFrom(opened).thing(post)).toBe(false)
    expect(goneFrom(atHome({ isAll: false })).thing(post)).toBe(false)
    expect(goneFrom(atHome({ circles: [] })).other('family')).toBe(true)
    expect(goneFrom(opened).other('family')).toBe(false)
  })
})
