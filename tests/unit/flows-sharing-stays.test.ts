import type { EndpointName } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPosting } from '../../web/src/flows/posting'
import { fakeMicrophone, fakeSound, no, yes } from '../support/flows'
import { heldBack, says } from '../support/held-back'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const person = (id: string) => ({ id, name: id, callName: null, role: 'core', joined: true, confirmed: null })
const circle = (id: string) => ({ id, name: id, members: ['arjun', 'kamala', 'meera'].map(person) })
const list = (items: unknown[]) => yes({ items, next: null })
const LETTER = yes({ id: 'l1', deliveries: [], to: { personId: 'kamala', name: 'kamala' } })
const draft = (more: object) => yes({ id: 'd1', status: 'waiting', text: null, doubtful: [], ...more })
const picture = () => new File(['a picture'], 'mango.jpg', { type: 'image/jpeg' })

/** Something with words and a picture, to Paati alone or to everybody at home. */
async function sharing(whom: 'one' | 'everybody', refused: unknown, slow: EndpointName[] = [], more: object = {}) {
  const backend = heldBack(slow, {
    ...{ seeProfile: yes(person('arjun')), seeCircles: list([circle('home'), circle('cousins')]) },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), seeConsents: list([AI]) },
    ...{ seeChildren: list([{ id: 'kuttima', name: 'Kuttima' }]), agree: yes({}), allowChild: yes({}) },
    ...{ startMedia: yes({ mediaId: 'm1', uploadUrl: 'https://files.test' }), finishMedia: yes({ status: 'ready' }) },
    ...{ startLetterDraft: draft({}), seeLetterDraft: draft({}), seeLetter: LETTER },
    ...{ createPost: refused, sendLetter: refused, ...more },
  })
  const flow = createPosting({
    ...{ call: backend.call, put: () => Promise.resolve(true), listen: fakeMicrophone().listen, sound: fakeSound },
    start: { circleId: 'home', ...(whom === 'one' && { personId: 'kamala' }) },
  })
  await flow.open()
  flow.write('For you')
  flow.add([picture()], 'picture')
  const now = () => {
    const state = flow.now()
    if (state.show !== 'writing') throw new Error(`It shows ${state.show}`)
    return state
  }
  const went = () => backend.inputs(whom === 'one' ? 'sendLetter' : 'createPost')
  const other = () => backend.times(whom === 'one' ? 'createPost' : 'sendLetter')
  const nowItWorks = () => {
    Object.assign(backend.answers, { createPost: yes({ id: 'p1' }), sendLetter: LETTER })
  }
  return { flow, backend, now, went, other, nowItWorks }
}
const AI = { kind: 'ai_processing', granted: true }
type Sharing = Awaited<ReturnType<typeof sharing>>
type Whom = Parameters<typeof sharing>[0]

const does = (what: (one: Sharing) => void) => (one: Sharing) => {
  what(one)
}
const CHANGES: [string, Whom, (one: Sharing) => unknown][] = (['one', 'everybody'] as const).flatMap((whom) => [
  [
    'words',
    whom,
    does(({ flow }) => {
      flow.write('Something else')
    }),
  ],
  [
    'another picture',
    whom,
    does(({ flow }) => {
      flow.add([picture()], 'picture')
    }),
  ],
  [
    'a page',
    whom,
    does(({ flow }) => {
      flow.add([picture()], 'page')
    }),
  ],
  [
    'no picture',
    whom,
    does(({ flow, now }) => {
      flow.remove(now().files[0]?.key ?? '')
    }),
  ],
  ['a recording', whom, ({ flow }) => says(flow)],
  [
    'the day it happened',
    whom,
    does(({ flow }) => {
      flow.happenedIn({ year: 1984 } as never)
    }),
  ],
  [
    'when',
    whom,
    does(({ flow }) => {
      flow.when({ is: 'slow_post' })
    }),
  ],
  [
    'another circle',
    whom,
    does(({ flow }) => {
      flow.choose('cousins' as never)
    }),
  ],
  [
    'a child',
    whom,
    does(({ flow }) => {
      flow.chooseChild('kuttima' as never)
    }),
  ],
  [
    'somebody else',
    whom,
    does(({ flow }) => {
      flow.sendTo('one')
      flow.chooseReader('meera' as never)
    }),
  ],
  [
    'to one or to everybody',
    whom,
    does(({ flow }) => {
      flow.sendTo(whom === 'one' ? 'everybody' : 'one')
    }),
  ],
])
const seen = ({ now }: Sharing) => {
  const { words, files, recorder, happened, when, chosen, forChild, to, reader } = now()
  return { words, files, recorder, happened, when, chosen, forChild, to, reader: reader?.personId }
}

describe('what was chosen stays chosen', () => {
  it.each(CHANGES)('while it waits for a yes: %s (%s)', async (_, whom, taps) => {
    const one = await sharing(whom, no('check_needed'), ['agree'])
    await one.flow.send()
    one.nowItWorks()
    const [before, going] = [seen(one), one.flow.agree()]
    await taps(one)
    expect(seen(one)).toEqual(before)
    one.backend.letGo()
    await going
    expect(one.flow.now()).toMatchObject({ show: 'shared' })
    const [first, second] = one.went()
    expect([second, one.went().length, one.other()]).toEqual([first, 2, 0])
  })

  it.each(CHANGES)('while it goes: %s (%s)', async (_, whom, taps) => {
    const one = await sharing(whom, no('sign_in_required'), ['sendLetter', 'createPost'])
    const [before, going] = [seen(one), one.flow.send()]
    await taps(one)
    one.backend.letGo()
    await going
    expect([seen(one), one.now().trouble]).toEqual([before, 'signed_out'])
  })
})

describe('after signing in', () => {
  it.each(['one', 'everybody'] as const)('it goes when nothing was changed since (%s)', async (whom) => {
    const one = await sharing(whom, no('sign_in_required'))
    await one.flow.send()
    one.nowItWorks()
    await one.flow.signedIn()
    expect([one.went().length, one.other(), one.flow.now().show]).toEqual([2, 0, 'shared'])
  })

  it.each(CHANGES)('it waits until they press "send" when something was: %s (%s)', async (_, whom, taps) => {
    const one = await sharing(whom, no('sign_in_required'))
    await one.flow.send()
    one.nowItWorks()
    await taps(one)
    await one.flow.signedIn()
    expect([one.went().length, one.other()]).toEqual([1, 0])
    expect(one.now()).toMatchObject({ sending: false, trouble: null })
  })
})

describe('what AI wrote down meanwhile', () => {
  const READ = draft({ status: 'ready', text: 'What Paati said' })
  async function reads(refused: unknown, slow: EndpointName[], more: object = {}) {
    const one = await sharing('one', refused, slow, more)
    await says(one.flow)
    await one.flow.read('voice')
    expect(one.now()).toMatchObject({ reading: { is: 'waiting' } })
    one.backend.answers.seeLetterDraft = READ
    return one
  }
  const WITH_IT = { words: 'For you\n\nWhat Paati said', reading: { is: 'ready' }, sending: false, trouble: null }

  it.each([
    ['their yes to the check', 'agree', 'check_needed'],
    ['their yes to a child', 'allowChild', 'child_not_allowed_here'],
  ] as const)('is read by them before it goes, when it comes during %s', async (_, name, error) => {
    const places = list([{ circleId: 'home', isAllowed: false, saidYes: false, waitsFor: [] }])
    const one = await reads(no(error), [name], { seeChildCircles: places, seeParents: list([]) })
    one.flow.chooseChild('kuttima' as never)
    await one.flow.send()
    one.nowItWorks()
    const going = one.flow[name]()
    await vi.advanceTimersByTimeAsync(4000)
    expect(one.now()).toMatchObject({ words: 'For you', sending: true })
    one.backend.letGo()
    await going
    expect(one.now()).toMatchObject({ ...WITH_IT, notAllowed: [] })
    expect(one.went()).toHaveLength(1)
    await one.flow.send()
    expect(one.went().at(-1)).toMatchObject({ text: WITH_IT.words, draftId: 'd1' })
  })

  it('is read by them before it goes, when it comes while it goes or they sign in', async () => {
    for (const slow of [['sendLetter'], []] as EndpointName[][]) {
      const one = await reads(no('sign_in_required'), slow)
      const going = one.flow.send()
      if (slow.length > 0) await vi.advanceTimersByTimeAsync(4000)
      one.backend.letGo()
      await going
      await vi.advanceTimersByTimeAsync(4000)
      one.nowItWorks()
      await one.flow.signedIn()
      expect(one.now()).toMatchObject(WITH_IT)
      expect(one.went()).toHaveLength(1)
      one.flow.close()
    }
  })
})
