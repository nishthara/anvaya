import type { PersonId } from '@anvaya/shared'
import { describe, expect, it } from 'vitest'
import { allUnsentOf } from '../../web/src/flows/tell-kept'
import { createUnsent } from '../../web/src/flows/unsent'
import { no, scripted, yes } from '../support/flows'

const appa = 'appa' as PersonId

/** What happens on the phone, in its order. */
function onAPhone(answers: object) {
  const happens: string[] = []
  const backend = scripted({ seeProfile: yes({ id: appa }), ...answers })
  const unsent = createUnsent({
    who: () => appa,
    forget: async (whose) => {
      await Promise.resolve()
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
      expect(happens).toEqual(['forgets appa', 'signOut'])
    },
  )

  it.each([yes({ done: true }), no('offline'), no('internal')])(
    'goes with a closed account, also when the answer was lost: %j',
    async (answer) => {
      const { call, happens } = onAPhone({ closeAccount: answer })
      await call('closeAccount', {} as never)
      expect(happens).toEqual(['closeAccount', 'forgets appa'])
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

  it('is one person’s, spoken and typed, and nobody else’s', () => {
    expect(allUnsentOf(appa)).toEqual(['tell-appa-', 'typed-tell-appa-'])
  })
})
