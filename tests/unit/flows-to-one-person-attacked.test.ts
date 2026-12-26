import { expect, it } from 'vitest'
import { createPosting } from '../../web/src/flows/posting'
import { fakeMicrophone, fakeSound, no, scripted, yes } from '../support/flows'

const person = (id: string, more: object = {}) => ({
  ...{ id, name: id, callName: null, role: 'member', joined: true, confirmed: null, ...more },
})
const circle = (id: string) => ({ id, name: id, members: [person('arjun'), person('kamala'), person('meera')] })
const list = (items: unknown[]) => yes({ items, next: null })
const letter = { id: 'l1', deliveries: [], to: { personId: 'kamala', name: 'kamala' } }

/** What is said is held until it is let go. */
async function posting(held: 'agree' | 'allowChild' | 'sendLetter' | 'none', answers: object) {
  const backend = scripted({
    ...{ seeProfile: yes({ id: 'arjun', name: 'Arjun', language: 'en-IN' }), seeConsents: list([]) },
    ...{
      seeCircles: list([circle('home'), circle('cousins')]),
      seeChildren: list([{ id: 'kuttima', name: 'Kuttima' }]),
    },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), agree: yes({}), allowChild: yes({}) },
    ...{ createPost: yes({ id: 'p1' }), seeLetter: yes(letter), ...answers },
  })
  let letGo = (): void => undefined
  const waits = new Promise<void>((resolve) => (letGo = resolve))
  const call: typeof backend.call = async (name, input) => {
    if (name === held) await waits
    return backend.call(name, input)
  }
  const start = { circleId: 'home', personId: 'kamala' }
  const listen = fakeMicrophone().listen
  const flow = createPosting({ call, put: () => Promise.resolve(true), listen, sound: fakeSound, start })
  await flow.open()
  flow.write('Only for you')
  const sent = () => backend.asked.filter(({ name }) => name === 'sendLetter').map(({ input }) => input)
  return { flow, backend, sent, letGo, posted: () => backend.times('createPost') }
}

it('stays a letter to that person when they tap everybody while it goes', async () => {
  const { flow, sent, posted, letGo } = await posting('sendLetter', { sendLetter: yes(letter) })
  const going = flow.send()
  flow.sendTo('everybody')
  flow.choose('cousins' as never)
  letGo()
  await going
  expect([sent().length, posted()]).toEqual([1, 0])
  expect(sent()).toMatchObject([{ circleId: 'home', to: { personId: 'kamala' } }])
  expect(flow.now()).toMatchObject({ show: 'shared', reader: { name: 'kamala' } })
})

it.each([
  [
    'everybody',
    (flow: Flow) => {
      flow.sendTo('everybody')
    },
  ],
  [
    'somebody else',
    (flow: Flow) => {
      flow.chooseReader('meera' as never)
    },
  ],
] as const)('that waits for their age never goes to %s, whom they tap meanwhile', async (_, taps) => {
  const { flow, backend, sent, posted, letGo } = await posting('agree', { sendLetter: no('check_needed') })
  await flow.send()
  const asked = sent().length
  backend.answers.sendLetter = yes(letter)
  const going = flow.agree()
  taps(flow)
  letGo()
  await going
  expect(posted()).toBe(0)
  for (const one of sent().slice(asked)) expect(one).toMatchObject({ to: { personId: 'kamala' } })
})
type Flow = Awaited<ReturnType<typeof posting>>['flow']

it('that waits for a yes to their child never goes to everybody, whom they tap meanwhile', async () => {
  const places = list([{ circleId: 'home', isAllowed: false, saidYes: false, waitsFor: [] }])
  const more = { seeChildCircles: places, seeParents: list([]), sendLetter: no('child_not_allowed_here') }
  const { flow, posted, letGo } = await posting('allowChild', more)
  flow.chooseChild('kuttima' as never)
  await flow.send()
  expect(flow.now()).toMatchObject({ notAllowed: [{ needsMyYes: true }] })
  const going = flow.allowChild()
  flow.sendTo('everybody')
  letGo()
  await going
  expect(posted()).toBe(0)
})

it('goes once they are signed in again, but not to somebody whom they tapped since', async () => {
  const { flow, backend, sent, posted } = await posting('none', { sendLetter: no('sign_in_required') })
  await flow.send()
  expect(flow.now()).toMatchObject({ trouble: 'signed_out' })
  backend.answers.sendLetter = yes(letter)
  flow.sendTo('everybody')
  await flow.signedIn()
  expect([sent().length, posted()]).toEqual([1, 0])
  expect(flow.now()).toMatchObject({ show: 'writing', to: 'everybody', trouble: null })

  flow.sendTo('one')
  flow.chooseReader('meera' as never)
  backend.answers.sendLetter = no('sign_in_required')
  await flow.send()
  backend.answers.sendLetter = yes(letter)
  await flow.signedIn()
  expect(sent().slice(1)).toMatchObject([{ to: { personId: 'meera' } }, { to: { personId: 'meera' } }])
  expect([posted(), flow.now().show]).toEqual([0, 'shared'])
})

it('leaves the choice alone while it goes, so a no never stands beside another circle', async () => {
  const { flow, letGo } = await posting('sendLetter', { sendLetter: no('sign_in_required') })
  const going = flow.send()
  flow.sendTo('everybody')
  flow.choose('cousins' as never)
  flow.chooseReader('meera' as never)
  flow.chooseChild('kuttima' as never)
  flow.when({ is: 'slow_post' })
  letGo()
  await going
  expect(flow.now()).toMatchObject({
    ...{ show: 'writing', trouble: 'signed_out', chosen: ['home'], to: 'one', forChild: null },
    ...{ reader: { personId: 'kamala' }, when: { is: 'now' } },
  })
})
