import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isReadyToPost, nobodyIn } from '../../web/src/flows'
import { createPosting } from '../../web/src/flows/posting'
import { fakeMicrophone, fakeSound, scripted, yes } from '../support/flows'

const ARJUN = { id: 'arjun', name: 'Arjun', language: 'en-IN' }
const HOME = { id: 'home', name: 'Home', members: [ARJUN, { id: 'kavya', name: 'Kavya' }] }
const NEW = { id: 'new', name: 'Cousins', members: [ARJUN] }
const list = (items: unknown[]) => yes({ items, next: null })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

async function posting(circleId: string) {
  const { call, asked } = scripted({
    ...{ seeProfile: yes(ARJUN), seeCircles: list([HOME, NEW]), seeConsents: list([]) },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), createPost: yes({ id: 'p1' }) },
    ...{ seePost: yes({ id: 'p1' }), sendLetter: yes({ id: 'l1' }), seeLetter: yes({ id: 'l1' }) },
  })
  const needs = { call, put: vi.fn(), listen: fakeMicrophone().listen, sound: fakeSound }
  const flow = createPosting({ ...needs, start: { circleId } })
  await flow.open()
  flow.write('See you at the wedding')
  const now = () => {
    const state = flow.now()
    if (state.show !== 'writing') throw new Error(`It shows ${state.show}`)
    return state
  }
  const into = () =>
    asked.filter(({ name }) => name === 'sendLetter').map(({ input }) => (input as { circleId: string }).circleId)
  return { flow, now, into, asked }
}

describe('a letter to a circle where nobody else is yet', () => {
  it.each([{ is: 'slow_post' }, { is: 'day', day: '2026-12-30' }] as const)('is not sent, as %o', async (when) => {
    const { flow, now, into } = await posting('new')
    flow.when(when)
    expect(nobodyIn(now())).toEqual(['new'])
    expect(isReadyToPost(now())).toBe(false)
    await flow.send()
    expect(into()).toEqual([])
    expect(now().trouble).toBeNull()
    flow.close()
  })

  it('can be shared there now, for whoever comes', async () => {
    const { flow, now, asked } = await posting('new')
    expect(nobodyIn(now())).toEqual([])
    expect(isReadyToPost(now())).toBe(true)
    await flow.send()
    expect(asked.some(({ name }) => name === 'createPost')).toBe(true)
    flow.close()
  })

  it('goes to the other circle that was chosen, and only there', async () => {
    const { flow, now, into } = await posting('new')
    flow.choose('home' as never)
    flow.when({ is: 'slow_post' })
    expect(nobodyIn(now())).toEqual(['new'])
    await flow.send()
    expect(into()).toEqual(['home'])
    expect(flow.now().show).toBe('shared')
    flow.close()
  })
})
