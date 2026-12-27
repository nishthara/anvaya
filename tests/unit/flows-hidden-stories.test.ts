import { describe, expect, it } from 'vitest'
import { createHiddenStories, oneOf, whomToContact } from '../../web/src/flows/hidden-stories'
import { no, scripted, yes } from '../support/flows'

const told = (turnId: string, toldAt: string) => ({ turnId, toldAt, teller: { personId: 'suresh', name: 'Suresh' } })
const items = [told('late', '2026-12-20T10:00:00Z'), told('early', '2026-12-01T10:00:00Z')]

async function opened(showStoryAgain: object) {
  const backend = scripted({ seeHiddenStories: yes({ items, next: null }), showStoryAgain } as never)
  const flow = createHiddenStories(backend.call, 'home' as never)
  await flow.open()
  const seen = () => {
    const now = flow.now()
    if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
    return now.data
  }
  return { flow, seen, asked: backend.asked }
}

describe('stories hidden in a circle', () => {
  it('one that is shown again stays where it is until the list is opened anew', async () => {
    const { flow, seen, asked } = await opened(yes({ done: true }))
    expect(await flow.showAgain('late' as never)).toBe(true)
    expect(asked).toContainEqual({ name: 'showStoryAgain', input: { circleId: 'home', turnId: 'late' } })
    expect(seen()).toMatchObject({
      stories: [
        { turnId: 'late', isBack: true },
        { turnId: 'early', isBack: false },
      ],
      doing: 'nothing',
      trouble: null,
    })
    flow.close()
  })

  it('says beside the one why it is still hidden', async () => {
    const { flow, seen } = await opened(no('offline'))
    expect(await flow.showAgain('early' as never)).toBe(false)
    expect(seen()).toMatchObject({ doing: 'nothing', trouble: { of: 'early', why: 'offline' } })
    expect(seen().stories.every(({ isBack }) => !isBack)).toBe(true)
    flow.close()
  })
})

it('names everybody who runs the circle to the teller, as they call them', () => {
  const members = [
    { id: 'suresh', name: 'Suresh', callName: null, role: 'member' },
    { id: 'meera', name: 'Meera', callName: 'Akka', role: 'core' },
    { id: 'arjun', name: 'Arjun', callName: null, role: 'core' },
  ] as never
  const people = whomToContact(members, 'suresh' as never)
  expect(people).toEqual([
    { id: 'meera', name: 'Akka' },
    { id: 'arjun', name: 'Arjun' },
  ])
  expect(oneOf(people.map(({ name }) => name))('en-IN')).toBe('Akka or Arjun')
  expect(whomToContact(members, 'meera' as never).map(({ id }) => id)).toEqual(['arjun'])
})
