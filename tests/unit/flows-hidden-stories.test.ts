import { describe, expect, it } from 'vitest'
import {
  createHiddenStories,
  createHidingStory,
  createShowingMine,
  oneOf,
  whomToContact,
} from '../../web/src/flows/hidden-stories'
import { no, scripted, yes } from '../support/flows'

const told = (turnId: string, toldAt: string) => ({ turnId, toldAt, teller: { personId: 'suresh', name: 'Suresh' } })
const items = [told('late', '2026-12-20T10:00:00Z'), told('early', '2026-12-01T10:00:00Z')]

async function opened(showStoryAgain: object) {
  const backend = scripted({ seeHiddenStories: yes({ items, next: null }), showStoryAgain })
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
  it('shows those told before when asked, and one shown again there keeps its place', async () => {
    const { call, asked, answers } = scripted({
      seeHiddenStories: yes({ items: items.slice(0, 1), next: 'then' }),
      showStoryAgain: yes({ done: true }),
    })
    const flow = createHiddenStories(call, 'home' as never)
    await flow.open()
    expect(flow.now()).toMatchObject({ data: { stories: [{ turnId: 'late' }], more: 'there' } })
    answers.seeHiddenStories = yes({ items: items.slice(1), next: null })
    await flow.more()
    expect(asked.at(-1)?.input).toEqual({ circleId: 'home', before: 'then' })
    await flow.showAgain('early' as never)
    const stories = [
      { turnId: 'late', isBack: false },
      { turnId: 'early', isBack: true },
    ]
    expect(flow.now()).toMatchObject({ data: { stories, more: 'none' } })
    flow.close()
  })

  it('whoever told it reads why it didn’t come back, without any list', async () => {
    const { call, asked } = scripted({ showStoryAgain: no('offline') })
    const flow = createShowingMine(call, 'late' as never, 'home' as never)
    expect(await flow.showAgain()).toBe(false)
    expect(flow.now()).toEqual({ doing: 'nothing', trouble: { of: 'late', why: 'offline' } })
    expect(asked).toEqual([{ name: 'showStoryAgain', input: { circleId: 'home', turnId: 'late' } }])
  })

  it('hiding one is there at once, asks nobody first, and says why when it didn’t work', async () => {
    const { call, asked, answers } = scripted({ takeOutStory: no('offline') })
    const flow = createHidingStory(call, 'late' as never, { id: 'home' as never, name: 'Raman family' })
    expect(flow.now()).toMatchObject({ places: [{ circleId: 'home', since: 'runs' }], doing: 'nothing' })
    expect(asked).toEqual([])
    expect(await flow.take('home' as never)).toBe(false)
    expect(flow.now().trouble).toBe('offline')
    answers.takeOutStory = yes({ done: true })
    expect(await flow.take('home' as never)).toBe(true)
    expect(flow.now()).toMatchObject({ trouble: null, takenFrom: 'home' })
    expect(asked.at(-1)).toEqual({ name: 'takeOutStory', input: { circleId: 'home', turnId: 'late' } })
  })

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
