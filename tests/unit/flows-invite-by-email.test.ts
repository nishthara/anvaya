import { describe, expect, it, vi } from 'vitest'
import { createInvite } from '../../web/src/flows/invite'
import { no, scripted, yes } from '../support/flows'

describe('inviting by email', () => {
  const members = [{ id: 'raman', name: 'Raman', callName: 'Appa', joined: false }]
  const seeCircle = yes({ id: 'circle', name: 'Raman family', members })
  const MEERA = { name: 'Meera', callName: '', language: 'en-IN' } as const
  const invited = (linkUrl: string | null) => yes({ done: true, linkUrl })

  async function inviting(answers: object) {
    const backend = scripted({ seeCircle, ...answers })
    const flow = createInvite({ call: backend.call, circleId: 'circle' as never })
    await flow.open()
    return { backend, flow }
  }

  it('takes an email only where emails are sent, and knows that before the form is there', async () => {
    const shown: unknown[] = []
    for (const seeLimits of [yes({ newPasswordByEmail: true }), yes({}), no('offline')]) {
      const { flow } = await inviting({ seeLimits })
      shown.push(flow.now())
    }
    expect(shown).toMatchObject([true, false, false].map((byEmail) => ({ show: 'form', byEmail })))
  })

  it('sends it by email to somebody new, or to somebody who is there already', async () => {
    const { backend, flow } = await inviting({ seeLimits: yes({ newPasswordByEmail: true }), invite: invited(null) })
    await flow.invite(MEERA, undefined, ' meera@example.com ')
    const email = 'meera@example.com'
    expect(backend.asked.at(-1)?.input).toMatchObject({ email, who: { kind: 'new', name: 'Meera' } })
    expect(flow.now()).toMatchObject({ show: 'invited', name: 'Meera', linkUrl: null, email })
    flow.another()
    expect(flow.now()).toMatchObject({ show: 'form', byEmail: true })
    await flow.inviteToTheirPlace({ personId: 'raman' as never, name: 'Appa' }, undefined, 'appa@example.com')
    const who = { kind: 'already_here', personId: 'raman' }
    expect(backend.asked.at(-1)?.input).toEqual({ circleId: 'circle', email: 'appa@example.com', who })
  })

  it('asks nobody when it is no email, and takes an empty one as none', async () => {
    const { backend, flow } = await inviting({ invite: invited('https://anvaya.test/join#x') })
    await flow.invite(MEERA, undefined, 'meera at example')
    expect(flow.now()).toMatchObject({ show: 'form', sending: false, trouble: 'email' })
    expect(backend.times('invite')).toBe(0)
    flow.another()
    expect(flow.now()).toMatchObject({ show: 'form', trouble: null })
    await flow.invite(MEERA, undefined, '  ')
    expect(backend.asked.at(-1)?.input).not.toHaveProperty('email')
    expect(flow.now()).toMatchObject({ show: 'invited', email: null })
  })

  const sentTo = async (answers: object) => {
    const { backend, flow } = await inviting({ seeLimits: yes({ newPasswordByEmail: true }), ...answers })
    backend.answers.invite = yes({ done: true, invitationId: 'i2', linkUrl: null })
    await flow.invite(MEERA, undefined, 'mera@example.com')
    return { backend, flow }
  }

  it('takes back the very invitation that was just sent', async () => {
    vi.useFakeTimers()
    const { backend, flow } = await sentTo({ takeBackInvitation: yes({ done: true }) })
    expect(flow.now()).toMatchObject({ show: 'invited', takingBack: 'no' })
    const taking = flow.takeBack()
    void flow.takeBack()
    expect(flow.now()).toMatchObject({ show: 'invited', takingBack: 'working' })
    await vi.runAllTimersAsync()
    await taking
    vi.useRealTimers()
    expect(backend.times('takeBackInvitation')).toBe(1)
    expect(backend.asked.at(-1)?.input).toEqual({ circleId: 'circle', invitationId: 'i2' })
    expect(flow.now()).toMatchObject({ show: 'invited', takingBack: 'done', email: 'mera@example.com' })
    flow.another()
    expect(flow.now()).toMatchObject({ show: 'form', byEmail: true })
  })

  it.each(['not_found', 'offline', 'sign_in_required', 'internal_error'])(
    'never says that it was taken back at %s',
    async (error) => {
      const { flow } = await sentTo({ takeBackInvitation: no(error) })
      await flow.takeBack()
      const why = { not_found: 'not_found', offline: 'offline', sign_in_required: 'signed_out' }[error] ?? 'failed'
      expect(flow.now()).toMatchObject({ show: 'invited', takingBack: why, email: 'mera@example.com' })
    },
  )
})
