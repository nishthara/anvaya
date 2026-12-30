import type { PersonId } from '@anvaya/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Call } from '../../web/src/api/client'
import type { Left } from '../../web/src/flows/open-tabs'
import { createOverheard } from '../../web/src/flows/overheard'
import { createTell } from '../../web/src/flows/tell'
import type { TellFlow, TellState } from '../../web/src/flows/tell'
import { allUnsentOf } from '../../web/src/flows/tell-kept'
import type { Typed } from '../../web/src/flows/tell-kept'
import { theirsAlone } from '../../web/src/flows/theirs'
import { createUnsent } from '../../web/src/flows/unsent'
import { createWhoIsHere } from '../../web/src/flows/who-is-here'
import { createMemoryDrafts } from '../support/drafts'
import { fakeMicrophone, fakeSound, no, scripted, yes } from '../support/flows'

const [appa, kamala] = ['appa', 'kamala'] as PersonId[] as [PersonId, PersonId]
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const TELLS = 'tells the other tabs of appa'

/** What happens on the phone, in its order. */
function onAPhone(answers: object, forget = () => Promise.resolve()) {
  const happens: string[] = []
  const backend = scripted({ seeProfile: yes({ id: appa }), ...answers })
  const unsent = createUnsent({
    here: { who: () => appa, leaves: () => undefined },
    overheard: { leaves: () => undefined },
    tabs: { tell: ({ whose }) => happens.push(`tells the other tabs of ${whose}`), hear: () => undefined },
    async forget(whose) {
      await forget()
      happens.push(`forgets ${whose}`)
    },
  })
  const call = unsent.listenIn((name, input, as) => {
    happens.push(name)
    return backend.call(name, input, as)
  })
  return { call, happens }
}

describe('what somebody said or typed and never sent', () => {
  it.each([yes({ done: true }), ...['offline', 'internal', 'sign_in_required'].map((error) => no(error))])(
    'has left the phone before signing out is asked for, whatever the answer: %j',
    async (answer) => {
      const { call, happens } = onAPhone({ signOut: answer })
      expect(await call('signOut', {})).toEqual(answer)
      const isOut = !('error' in answer) || answer.error === 'sign_in_required'
      expect(happens).toEqual(['forgets appa', 'signOut', ...(isOut ? [TELLS] : [])])
    },
  )

  it.each([yes({ done: true }), no('offline'), no('internal')])(
    'goes with a closed account, also when the answer was lost: %j',
    async (answer) => {
      const { call, happens } = onAPhone({ closeAccount: answer })
      await call('closeAccount', {} as never)
      expect(happens).toEqual(['closeAccount', 'forgets appa', ...(answer.ok ? [TELLS] : [])])
    },
  )

  it.each(['wrong_credentials', 'last_core_member', 'too_many_tries', 'sign_in_required'])(
    'stays when the account wasn’t closed: %s',
    async (error) => {
      const { call, happens } = onAPhone({ closeAccount: no(error) })
      await call('closeAccount', {} as never)
      expect(happens).toEqual(['closeAccount'])
    },
  )

  it('stays when they are only signed out from elsewhere', async () => {
    const { call, happens } = onAPhone({ seeProfile: no('sign_in_required') })
    await call('seeProfile', {})
    expect(happens).toEqual(['seeProfile'])
  })

  it('never keeps somebody from signing out, or from hearing that it is done, when the phone doesn’t answer', async () => {
    for (const name of ['signOut', 'closeAccount'] as const) {
      const { call, happens } = onAPhone({ [name]: yes({ done: true }) }, () => new Promise(() => undefined))
      const done = call(name, {})
      await vi.advanceTimersByTimeAsync(3000)
      expect(await done).toEqual(yes({ done: true }))
      expect(happens).toEqual([name, TELLS])
    }
  })

  it('is one person’s, spoken and typed, and nobody else’s', () => {
    expect(allUnsentOf(appa)).toEqual(['tell-appa-', 'typed-tell-appa-'])
  })
})

/** One phone with two tabs of one browser: what one says, the other hears, and both have the same storage. */
function twoTabs() {
  const typed = createMemoryDrafts<Typed>()
  const hearing: ((left: Left) => void)[] = []
  const answers = {
    ...{ seeProfile: yes({ id: appa, language: 'en-IN' }), signOut: yes({ done: true }) },
    ...{
      seeCircle: yes({ id: 'home', members: [] }),
      seeLimits: yes({ storySeconds: 60 }),
      seeConsents: yes({ items: [] }),
    },
    seeThread: yes({
      ...{ id: 't1', circleId: 'home', teller: { personId: appa } },
      turns: [{ id: 'q1', kind: 'question', text: 'Why?', author: { personId: 'arjun' } }],
    }),
  }
  const { call: asks, answers: said } = scripted(answers)
  const tab = () => {
    const overheard = createOverheard()
    const whoHere = createWhoIsHere(overheard)
    const mine = hearing.length
    const unsent = createUnsent({
      ...{ here: whoHere, overheard },
      tabs: {
        hear: (heard) => hearing.push(heard),
        tell: (left) => {
          hearing.forEach((hears, at) => {
            if (at !== mine) hears(left)
          })
        },
      },
      async forget(whose) {
        for (const key of typed.drafts.keys())
          if (allUnsentOf(whose).some((one) => key.startsWith(one))) await typed.remove(key)
      },
    })
    const call = unsent.listenIn(whoHere.listenIn(overheard.listenIn(asks)))
    const make = (over: Call) =>
      createTell({
        ...{ call: over, threadId: 't1' as never, put: () => Promise.resolve(true), typed },
        ...{ drafts: createMemoryDrafts(), listen: fakeMicrophone().listen, sound: fakeSound },
      })
    return { call, overheard, whoHere, tell: theirsAlone<TellState, TellFlow>({ call, here: whoHere, make }) }
  }
  const hears = (whose: PersonId, at = Date.now()) => {
    for (const one of hearing) one({ whose, at })
  }
  return { one: tab(), other: tab(), typed, said, hears }
}

describe('a second tab that is open on the same phone', () => {
  it('shows nothing of what was typed, and keeps nothing, after signing out in the first', async () => {
    const { one, other, typed, said } = twoTabs()
    other.tell.watch(() => undefined)
    await Promise.all([one.call('seeProfile', {}), other.tell.open()])
    other.tell.write('We walked.')
    await vi.advanceTimersByTimeAsync(0)
    expect(typed.drafts.size).toBe(1)
    said.seeProfile = no('sign_in_required')
    said.seeThread = no('sign_in_required')
    await one.call('signOut', {})
    await vi.advanceTimersByTimeAsync(0)
    expect(other.tell.now()).toEqual({ show: 'signed_out' })
    other.tell.write('We walked home.')
    await vi.advanceTimersByTimeAsync(0)
    expect([...typed.drafts.keys()]).toEqual([])
  })

  it('keeps what is typed there when signing out didn’t arrive, because they are still signed in', async () => {
    const { one, other, typed, said } = twoTabs()
    other.tell.watch(() => undefined)
    await Promise.all([one.call('seeProfile', {}), other.tell.open()])
    other.tell.write('We walked.')
    said.signOut = no('offline')
    await one.call('signOut', {})
    await vi.advanceTimersByTimeAsync(0)
    expect(other.tell.now()).toMatchObject({ show: 'question', words: 'We walked.' })
    other.tell.write('We walked home.')
    await vi.advanceTimersByTimeAsync(0)
    expect([...typed.drafts.values()]).toEqual([{ words: 'We walked home.' }])
  })

  it('doesn’t clear what was said since they came back, when it hears of it late', async () => {
    const { other, typed, hears } = twoTabs()
    other.tell.watch(() => undefined)
    await other.tell.open()
    const signedOutAt = Date.now()
    await vi.advanceTimersByTimeAsync(60_000)
    await typed.save('typed-tell-appa-t2', { words: 'Since then.' })
    hears(appa, signedOutAt)
    await vi.advanceTimersByTimeAsync(0)
    expect([...typed.drafts.keys()]).toEqual(['typed-tell-appa-t2'])
    expect(other.whoHere.now(), 'the page begins anew all the same').toBe(1)
  })

  it('hears nothing of it when nobody knows whose it is, as behind a private link', async () => {
    const { other, hears } = twoTabs()
    const heard: string[] = []
    other.overheard.watch(({ who }) => heard.push(who))
    hears(appa)
    await vi.advanceTimersByTimeAsync(0)
    expect(heard).toEqual([])
    expect(other.whoHere.now()).toBe(0)
  })

  it('stays as it is when somebody else signed out', async () => {
    const { other, typed, hears } = twoTabs()
    other.tell.watch(() => undefined)
    await other.tell.open()
    other.tell.write('We walked.')
    hears(kamala)
    await vi.advanceTimersByTimeAsync(0)
    expect(other.tell.now()).toMatchObject({ show: 'question', words: 'We walked.' })
    expect(typed.drafts.size).toBe(1)
  })
})
