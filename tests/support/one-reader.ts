import { createPosting } from '../../web/src/flows/posting'
import { fakeMicrophone, fakeSound, scripted, yes } from './flows'

/** Arjun writes, and everybody that a letter could be for is in his circle. */
const ARJUN = { id: 'arjun', name: 'Arjun', language: 'en-IN' }
export const person = (id: string, more: object = {}) => ({
  ...{ id, name: id, callName: null, role: 'member', joined: true, confirmed: null, ...more },
})
export const members = (more: object = {}) => [
  person('arjun', { role: 'core', ...more }),
  person('kamala', { callName: 'Paati' }),
  person('meera'),
  person('suresh', { confirmed: 'waiting' }),
  person('ravi', { confirmed: 'no' }),
  person('thatha', { joined: false }),
  person('chithi', { joined: false }),
]
export const HOME = { id: 'home', name: 'Home', members: members() }
const COUSINS = { id: 'cousins', name: 'Cousins', members: [person('arjun'), person('meera'), person('kavya')] }
export const list = (items: unknown[]) => yes({ items, next: null })
export const letter = (more: object = {}) => ({
  id: 'l1',
  deliveries: [delivery('kamala')],
  to: named('kamala'),
  ...more,
})
export const named = (id: string) => ({ personId: id, name: id })
export const delivery = (id: string, status = 'landed') => ({
  ...{ person: named(id), status, landsOn: '2026-12-26', landsAt: '2026-12-26T10:00:00Z' },
})
const told = (id: string, teller: string, waiting: boolean) => ({ id, teller: named(teller), waiting })
export const card = { ...told('t1', 'chithi', false) }

export async function posting(answers: object = {}, start: object = { circleId: 'home' }) {
  let uploads = 0
  const backend = scripted({
    ...{ seeProfile: yes(ARJUN), seeCircles: list([HOME, COUSINS]), seeConsents: list([]), seeThreads: list([card]) },
    ...{ seeLimits: yes({ messageSeconds: 60, storySeconds: 300 }), finishMedia: yes({ status: 'ready' }) },
    ...{ seeThread: yes({ turns: [{ kind: 'story', author: named('chithi') }] }) },
    ...{ sendLetter: yes(letter()), seeLetter: yes(letter()), ...answers },
  })
  const call: typeof backend.call = (name, input) => {
    if (name !== 'startMedia') return backend.call(name, input)
    return Promise.resolve(yes({ mediaId: `m${String((uploads += 1))}`, uploadUrl: 'https://files.test' }) as never)
  }
  const put = () => Promise.resolve(true)
  const flow = createPosting({ call, put, listen: fakeMicrophone().listen, sound: fakeSound, start })
  /** Everything that the page showed, from its first moment. */
  const shown: ReturnType<typeof flow.now>[] = []
  flow.watch(() => shown.push(flow.now()))
  await flow.open()
  const now = () => {
    const state = flow.now()
    if (state.show !== 'writing') throw new Error(`It shows ${state.show}`)
    return state
  }
  const sent = () => backend.asked.filter(({ name }) => name === 'sendLetter').map(({ input }) => input)
  const posted = () => backend.times('createPost')
  return { flow, backend, now, shown, sent, posted }
}
export const to = (id: string) => ({ personId: id })
