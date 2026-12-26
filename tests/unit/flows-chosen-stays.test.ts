import type { EndpointName } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAsk } from '../../web/src/flows/ask'
import { fakeMicrophone, fakeSound, no, yes } from '../support/flows'
import { heldBack, says } from '../support/held-back'

const list = (items: unknown[]) => yes({ items, next: null })
const member = (id: string) => ({ id, name: id, joined: true, role: 'core', callName: null })
const HOME = { id: 'home', name: 'Home', members: ['arjun', 'kamala', 'meera'].map(member) }
const ASKED = yes({ thread: { id: 't', turns: [{ kind: 'question' }] }, linkUrl: 'https://a.test/#x', expiresAt: null })

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

async function asking(answer: unknown, slow: EndpointName[] = [], more: object = {}) {
  const backend = heldBack(slow, {
    ...{ seeProfile: yes({ id: 'arjun', name: 'Arjun' }), seeCircles: list([HOME]), agree: yes({}) },
    ...{ seeLimits: yes({ messageSeconds: 60 }), seeChildren: list([{ id: 'kuttima', name: 'Kuttima' }]) },
    startUpload: yes({ audioId: 'a1', uploadUrl: 'https://files.test/a1' }),
    ...{ allowChild: yes({}), addMember: yes(member('ravi')), ask: answer, ...more },
  })
  const flow = createAsk({
    ...{ call: backend.call, put: () => Promise.resolve(true) },
    ...{ listen: fakeMicrophone().listen, sound: fakeSound },
  })
  await flow.open()
  const now = () => {
    const state = flow.now()
    if (state.show !== 'question') throw new Error(`It shows ${state.show}`)
    return state
  }
  const choose = (id: string) => {
    flow.choose(now().people.find(({ personId }) => personId === (id as never)) ?? null)
  }
  choose('kamala')
  flow.write('What did you play?')
  return { flow, backend, now, choose }
}
const toKamala = { tellerId: 'kamala', question: { kind: 'text', text: 'What did you play?' } }

/** Everything that could be changed about a question. */
type Asking = Awaited<ReturnType<typeof asking>>
const CHANGES: [string, (one: Asking) => unknown][] = [
  [
    'somebody else',
    ({ choose }) => {
      choose('meera')
    },
  ],
  [
    'a child',
    ({ flow }) => {
      flow.chooseChild('kuttima' as never)
    },
  ],
  [
    'other words',
    ({ flow }) => {
      flow.write('Do you remember')
    },
  ],
  ['a recording', ({ flow }) => says(flow)],
]

describe('what was chosen for a question stays chosen while it is being sent', () => {
  it.each(CHANGES)('while it waits for their yes to the check: %s', async (_, taps) => {
    const one = await asking(no('check_needed'), ['agree'])
    await one.flow.send()
    one.backend.answers.ask = ASKED
    const going = one.flow.agree()
    expect(one.now()).toMatchObject({ sending: true })
    await taps(one)
    one.backend.letGo()
    await going
    expect(one.backend.inputs('ask')).toMatchObject([toKamala, toKamala])
    expect(one.backend.inputs('ask').at(-1)).not.toHaveProperty('forChildId')
    expect(one.flow.now()).toMatchObject({ show: 'sent', who: { personId: 'kamala' } })
  })

  it('while it waits for their yes to a child', async () => {
    const places = list([{ circleId: 'home', isAllowed: false, saidYes: false, waitsFor: [] }])
    const more = { seeChildCircles: places, seeParents: list([]) }
    const one = await asking(no('child_not_allowed_here'), ['allowChild'], more)
    one.flow.chooseChild('kuttima' as never)
    await one.flow.send()
    expect(one.now()).toMatchObject({ notAllowed: [{ needsMyYes: true }] })
    one.backend.answers.ask = ASKED
    const going = one.flow.allowChild()
    one.choose('meera')
    one.backend.letGo()
    await going
    expect(one.backend.inputs('ask').at(-1)).toMatchObject({ ...toKamala, forChildId: 'kuttima' })
  })

  it.each(CHANGES)('while it goes, so a no is about what is chosen: %s', async (_, taps) => {
    const one = await asking(no('sign_in_required'), ['ask'])
    const going = one.flow.send()
    await taps(one)
    one.backend.letGo()
    await going
    expect(one.now()).toMatchObject({
      ...{ who: { personId: 'kamala' }, forChild: null, words: 'What did you play?', trouble: 'signed_out' },
      recorder: { is: 'empty' },
    })
  })

  it('also when somebody who was just added arrives meanwhile', async () => {
    const one = await asking(no('check_needed'), ['addMember', 'agree'])
    const adding = one.flow.add('home' as never, { name: 'Ravi', callName: '', language: 'en-IN' } as never)
    await one.flow.send()
    const going = one.flow.agree()
    one.backend.letGo()
    await Promise.all([adding, going])
    for (const input of one.backend.inputs('ask')) expect(input).toMatchObject(toKamala)
  })
})

it('asks for a yes to a child only for the circle where the question goes', async () => {
  const places = list([{ circleId: 'home', isAllowed: false, saidYes: false, waitsFor: [] }])
  const seeCircles = list([HOME, { ...HOME, id: 'cousins', name: 'Cousins' }])
  const more = { seeCircles, seeChildCircles: places, seeParents: list([]) }
  const { flow, backend, now } = await asking(no('child_not_allowed_here'), [], more)
  flow.chooseChild('kuttima' as never)
  await flow.send()
  expect(now()).toMatchObject({ notAllowed: [{ circleId: 'home', needsMyYes: true }] })
  await flow.add('cousins' as never, { name: 'Ravi', callName: '', language: 'en-IN' })
  expect(now()).toMatchObject({ who: { circleId: 'cousins' }, notAllowed: [], trouble: null })
  await flow.allowChild()
  expect(backend.times('allowChild')).toBe(0)
})

describe('after signing in', () => {
  it('a question goes when nothing was chosen since', async () => {
    const { flow, backend } = await asking(no('sign_in_required'))
    await flow.send()
    backend.answers.ask = ASKED
    await flow.signedIn()
    expect(backend.inputs('ask')).toMatchObject([toKamala, toKamala])
    expect(flow.now()).toMatchObject({ show: 'sent' })
  })

  it.each(CHANGES)('it waits until they press "send" when something was: %s', async (_, taps) => {
    const one = await asking(no('sign_in_required'))
    await one.flow.send()
    one.backend.answers.ask = ASKED
    await taps(one)
    await one.flow.signedIn()
    expect(one.backend.times('ask')).toBe(1)
    expect(one.now()).toMatchObject({ sending: false, trouble: null })
    await one.flow.send()
    expect(one.flow.now()).toMatchObject({ show: 'sent' })
  })
})
