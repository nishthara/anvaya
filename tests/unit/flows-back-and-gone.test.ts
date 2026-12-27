import { describe, expect, it, vi } from 'vitest'
import { createCloseAccount } from '../../web/src/flows/close-account'
import { createRecovery } from '../../web/src/flows/recovery'
import { no, NO_PASSKEYS, scripted, yes } from '../support/flows'

const PHONE = {
  ...{ possible: () => true, deviceName: () => 'Android' },
  ...{ create: () => Promise.resolve({ id: 'made' } as never), use: () => Promise.resolve({ id: 'used' } as never) },
}
const OPTIONS = yes({ options: {} })
const entered = yes({ person: { id: 'paati' }, recoveryCode: 'new-code' })

describe('coming back with a recovery code', () => {
  async function open(answers: object = {}, phone = PHONE) {
    const backend = scripted({ startRecovery: OPTIONS, finishRecovery: entered, ...answers })
    const flow = createRecovery(backend.call, phone)
    await flow.open()
    return { backend, flow }
  }

  it('puts a passkey on this phone, and shows a new code once', async () => {
    const { backend, flow } = await open()
    expect(flow.now()).toEqual({ show: 'form', canPasskey: true, isKnown: true, sending: false, trouble: null })
    await flow.use('  filter-coffee-12 ')
    const code = 'filter-coffee-12'
    expect(backend.asked).toEqual([
      { name: 'startRecovery', input: { code } },
      { name: 'finishRecovery', input: { code, passkeyName: 'Android', passkey: { id: 'made' } } },
    ])
    expect(flow.now()).toEqual({ show: 'recovery_code', code: 'new-code' })
    // Opening the page again would lose it for good.
    await flow.open()
    expect(flow.now()).toMatchObject({ show: 'recovery_code' })
    flow.writtenDown()
    expect(flow.now()).toEqual({ show: 'signed_in' })
  })

  it('says whether it knows already what this phone can do', () => {
    const { call } = scripted({})
    expect(createRecovery(call, PHONE).now()).toMatchObject({ show: 'form', isKnown: false })
  })

  it.each([
    ['says that it can’t say', () => Promise.reject(new Error('No'))],
    ['never says it', () => new Promise<boolean>(() => undefined)],
  ])('is there after two seconds when the phone %s', async (_, possible) => {
    vi.useFakeTimers()
    const flow = createRecovery(scripted({}).call, { ...PHONE, possible })
    void flow.open()
    await vi.advanceTimersByTimeAsync(2000)
    vi.useRealTimers()
    expect(flow.now()).toMatchObject({ show: 'form', canPasskey: true, isKnown: true })
  })

  it('says before anything is typed that an old phone can’t do it', async () => {
    const { backend, flow } = await open({}, NO_PASSKEYS as never)
    expect(flow.now()).toMatchObject({ show: 'form', canPasskey: false })
    await flow.use('filter-coffee-12')
    expect(backend.asked).toEqual([])
  })

  it.each([
    ['wrong_credentials', 'wrong'],
    ['invalid_request', 'wrong'],
    ['too_many_tries', 'too_many_tries'],
    ['offline', 'offline'],
    ['internal', 'failed'],
  ])('at %s it says %s, and the form stays', async (error, trouble) => {
    const { flow } = await open({ startRecovery: no(error) })
    await flow.use('filter-coffee-12')
    expect(flow.now()).toMatchObject({ show: 'form', sending: false, trouble })
  })

  it('says no more than that nothing was made when the phone makes no passkey', async () => {
    const { flow } = await open({}, { ...PHONE, create: () => Promise.reject(new Error('No')) })
    await flow.use('filter-coffee-12')
    expect(flow.now()).toMatchObject({ show: 'form', trouble: 'no_passkey' })
  })

  it('after a lost answer the code may be used up, so it isn’t called wrong', async () => {
    const { backend, flow } = await open({ finishRecovery: no('offline') })
    await flow.use('filter-coffee-12')
    expect(flow.now()).toMatchObject({ show: 'form', sending: false, trouble: 'maybe_back' })
    backend.answers.startRecovery = no('wrong_credentials')
    await flow.use('filter-coffee-12')
    expect(flow.now()).toMatchObject({ trouble: 'maybe_back' })
    // Another code is simply another one.
    await flow.use('filter-coffee-13')
    expect(flow.now()).toMatchObject({ trouble: 'wrong' })
  })

  it('asks for nothing while no code is typed', async () => {
    const { backend, flow } = await open()
    await flow.use('   ')
    expect(backend.asked).toEqual([])
    expect(flow.now()).toMatchObject({ trouble: 'wrong' })
  })
})

describe('closing one’s own account', () => {
  const one = (id: string, role: string) => ({ id, role, joined: true })
  const circle = (name: string, members: object[]) => ({ id: name, name, members })
  const [me, meera] = [one('arjun', 'core'), one('meera', 'core')]
  async function open(circles: object[], answers: object = {}, hasPassword = true) {
    const backend = scripted({
      ...{ seeProfile: yes({ id: 'arjun' }), seeCircles: yes({ items: circles, next: null }) },
      ...{ seeWaysIn: yes({ hasPassword }), closeAccount: yes({ done: true }), startProof: OPTIONS, ...answers },
    })
    const flow = createCloseAccount(backend.call, PHONE)
    await flow.open()
    return { backend, flow }
  }

  it('needs their password, and then nobody is signed in', async () => {
    const { backend, flow } = await open([circle('Both', [me, meera]), circle('Alone', [me])])
    expect(flow.now()).toEqual({
      ...{ show: 'ready', data: { provesBy: 'password', nobodyElseRuns: [], isWorking: false, trouble: null } },
    })
    await flow.closeAccount('murukku-1996')
    expect(backend.asked.at(-1)).toEqual({ name: 'closeAccount', input: { proof: { password: 'murukku-1996' } } })
    expect(flow.now()).toEqual({ show: 'closed' })
    await flow.open()
    expect(flow.now()).toEqual({ show: 'closed' })
  })

  it('or their passkey', async () => {
    const { backend, flow } = await open([], {}, false)
    await flow.closeAccount()
    expect(backend.asked).toContainEqual({ name: 'startProof', input: { for: 'close_account' } })
    expect(backend.asked.at(-1)).toEqual({ name: 'closeAccount', input: { proof: { passkey: { id: 'used' } } } })
  })

  it('names the circles that nobody would run any more, and sends nothing', async () => {
    const { backend, flow } = await open([
      circle('Raman family', [me, one('appa', 'member')]),
      circle('Both', [me, meera]),
    ])
    expect(flow.now()).toMatchObject({ data: { nobodyElseRuns: ['Raman family'] } })
    await flow.closeAccount('murukku-1996')
    expect(backend.times('closeAccount')).toBe(0)
    expect(flow.now()).toMatchObject({ data: { trouble: 'nobody_else_runs' } })
  })

  it.each([
    ['wrong_credentials', 'wrong'],
    ['too_many_tries', 'too_many_tries'],
    ['last_core_member', 'nobody_else_runs'],
  ])('at %s nothing is closed, and it says %s', async (error, trouble) => {
    const { flow } = await open([], { closeAccount: no(error) })
    await flow.closeAccount('murukku-1996')
    expect(flow.now()).toMatchObject({ show: 'ready', data: { isWorking: false, trouble } })
  })

  it('without a connection before anything was sent, nothing is closed', async () => {
    const { flow } = await open([], { startProof: no('offline') }, false)
    await flow.closeAccount()
    expect(flow.now()).toMatchObject({ show: 'ready', data: { trouble: 'offline' } })
  })

  it.each([
    [true, 'closeAccount'],
    [false, 'startProof'],
  ])('after a lost answer it isn’t known, and trying again tells (password: %s)', async (hasPassword, first) => {
    const { backend, flow } = await open([], { closeAccount: no('offline') }, hasPassword)
    await flow.closeAccount('murukku-1996')
    expect(flow.now()).toMatchObject({ show: 'ready', data: { isWorking: false, trouble: 'not_known' } })
    // Still no connection.
    backend.answers[first as 'closeAccount'] = no('offline')
    await flow.closeAccount('murukku-1996')
    expect(flow.now()).toMatchObject({ data: { trouble: 'not_known' } })
    // Nobody is signed in any more, so it had arrived.
    backend.answers[first as 'closeAccount'] = no('sign_in_required')
    await flow.closeAccount('murukku-1996')
    expect(flow.now()).toEqual({ show: 'closed' })
  })

  it('and when it hadn’t arrived, the next answer counts as always', async () => {
    const { backend, flow } = await open([], { closeAccount: no('offline') })
    await flow.closeAccount('murukku-1996')
    backend.answers.closeAccount = no('wrong_credentials')
    await flow.closeAccount('murukku')
    expect(flow.now()).toMatchObject({ data: { trouble: 'wrong' } })
    backend.answers.closeAccount = no('sign_in_required')
    await flow.closeAccount('murukku-1996')
    expect(flow.now()).toMatchObject({ show: 'ready', data: { trouble: 'signed_out' } })
  })
})
