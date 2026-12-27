import { describe, expect, it, vi } from 'vitest'
import { createCare } from '../../web/src/flows/care'
import { no, scripted, yes } from '../support/flows'

const one = (id: string, role: string, joined = true) => ({ id, name: id, role, joined })
const [ARJUN, MEERA, APPA, SURESH] = [
  one('arjun', 'core'),
  one('meera', 'core'),
  one('appa', 'member', false),
  one('suresh', 'member'),
]
const parents = (...ids: string[]) => ids.map((personId) => ({ personId, name: personId }))
const done = yes({ done: true })

async function opened(answers: object, members: object[] = [ARJUN, MEERA, APPA, SURESH], me = 'arjun') {
  const children = [
    { id: 'k', name: 'Kuttima', parents: parents('arjun', 'meera') },
    { id: 'n', name: 'Nila', parents: parents('suresh') },
  ]
  const backend = scripted({
    ...{ seeProfile: yes({ id: me }), seeCircle: yes({ id: 'home', name: 'Raman family', members }) },
    ...{ seeCircleChildren: yes({ items: children, next: null }), seeChildren: yes({ items: [] }), ...answers },
  })
  const flow = createCare({ call: backend.call, circleId: 'home' as never })
  await flow.open()
  const seen = () => {
    const now = flow.now()
    if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
    return now.data
  }
  const about = (id: string) => seen().people.find(({ member }) => member.id === id)
  return { backend, flow, seen, about }
}
const id = (name: string) => name as never

describe('looking after a circle', () => {
  it('says what somebody who runs it can do with each person, and nothing about oneself', async () => {
    const { seen, about, flow } = await opened({})
    expect(seen()).toMatchObject({ runsIt: true, isOnlyOne: false, doing: { is: 'nothing' } })
    expect(about('arjun')).toMatchObject({ isMe: true, may: [] })
    expect(about('meera')).toMatchObject({ may: ['stop_running', 'take_out'] })
    expect(about('suresh')).toMatchObject({ may: ['let_run', 'take_out'] })
    // Somebody without an account can't run it.
    expect(about('appa')).toMatchObject({ may: ['take_out'] })
    flow.close()
  })

  it('whoever doesn’t run it can only leave', async () => {
    const { seen, flow } = await opened({}, undefined, 'suresh')
    expect(seen().runsIt).toBe(false)
    expect(seen().people.flatMap(({ may }) => may)).toEqual([])
    flow.close()
  })

  it('names a child only to whoever looks after that child together with the one who goes', async () => {
    const { about, flow } = await opened({})
    expect(about('meera')?.ourChildren).toEqual(['Kuttima'])
    expect(about('suresh')?.ourChildren).toEqual([])
    flow.close()
  })

  it('knows who looks after a child, also one who isn’t shown here', async () => {
    const without = await opened({})
    expect(without.seen().hasChild).toBe(false)
    without.flow.close()
    const { seen, flow } = await opened({ seeChildren: yes({ items: [{ id: 'elsewhere' }] }) })
    expect(seen().hasChild).toBe(true)
    flow.close()
  })

  it.each([
    ['takeOut', 'removeMember', {}],
    ['letRun', 'changeMember', { role: 'core' }],
    ['stopRunning', 'changeMember', { role: 'member' }],
  ] as const)('%s asks once, and shows the circle anew', async (does, request, more) => {
    const { backend, flow, seen } = await opened({ [request]: done })
    const looked = backend.times('seeCircle')
    const going = flow[does](id('suresh'))
    expect(seen().doing).toEqual({ is: 'working', what: does, personId: 'suresh' })
    expect(await flow.takeOut(id('meera'))).toBe(false)
    expect(await going).toBe(true)
    expect(backend.asked.filter(({ name }) => name === request)).toEqual([
      { name: request, input: { circleId: 'home', personId: 'suresh', ...more } },
    ])
    expect(backend.times('seeCircle')).toBe(looked + 1)
    expect(seen().doing).toEqual({ is: 'done', what: does, personId: 'suresh' })
    flow.close()
  })

  it('a second quick tap does nothing with whoever stands there now', async () => {
    const { backend, flow, seen } = await opened({ removeMember: done })
    backend.answers.seeCircle = yes({ id: 'home', name: 'Raman family', members: [ARJUN, SURESH] })
    const first = flow.takeOut(id('meera'))
    await vi.waitUntil(() => seen().people.length === 2)
    expect(await flow.takeOut(id('suresh'))).toBe(false)
    expect(await first).toBe(true)
    expect(backend.times('removeMember')).toBe(1)
    flow.close()
  })

  it.each([
    ['core_full', 'five_run_it'],
    ['last_core_member', 'nobody_else_runs'],
    ['must_join_first', 'not_joined'],
    ['offline', 'offline'],
    ['internal', 'failed'],
  ])('at %s nothing has changed, and it says %s', async (error, why) => {
    const { flow, seen } = await opened({ changeMember: no(error) })
    expect(await flow.letRun(id('suresh'))).toBe(false)
    expect(seen().doing).toEqual({ is: 'refused', what: 'letRun', personId: 'suresh', why })
    flow.close()
  })

  it('leaving leads away from it, and it isn’t asked for again', async () => {
    const { backend, flow } = await opened({ leaveCircle: done })
    const looked = backend.times('seeCircle')
    await flow.leave()
    expect(flow.now()).toEqual({ show: 'left', name: 'Raman family' })
    await flow.open()
    expect(flow.now()).toEqual({ show: 'left', name: 'Raman family' })
    expect(backend.times('seeCircle')).toBe(looked)
  })

  it('whoever was taken out just then has left too', async () => {
    const { flow } = await opened({ leaveCircle: no('not_found') })
    await flow.leave()
    expect(flow.now()).toMatchObject({ show: 'left' })
  })

  it('the only one who runs it reads before that they can’t leave, and nothing is sent', async () => {
    const { backend, flow, seen, about } = await opened({ leaveCircle: done }, [ARJUN, SURESH])
    expect(seen().isOnlyOne).toBe(true)
    await flow.leave()
    expect(backend.times('leaveCircle')).toBe(0)
    expect(seen().doing).toMatchObject({ is: 'refused', what: 'leave', why: 'nobody_else_runs' })
    expect(about('suresh')?.may).toContain('let_run')
    flow.close()
  })

  it('a no from the backend leaves them where they were', async () => {
    const { flow, seen } = await opened({ leaveCircle: no('last_core_member') })
    await flow.leave()
    expect(seen().doing).toEqual({ is: 'refused', what: 'leave', why: 'nobody_else_runs' })
    flow.close()
  })

  it('takes no tap for half a second when somebody joins meanwhile, because one can do more with them', async () => {
    const joins = { ...APPA, joined: true }
    const circle = (members: object[]) => yes({ id: 'home', name: 'Raman family', members })
    const { seen, flow, backend } = await opened({
      seeCircle: circle([ARJUN, APPA]),
      removeMember: done,
    })
    expect(seen().isResting).toBe(false)
    backend.answers.seeCircle = circle([ARJUN, joins])
    await flow.open()
    expect(seen()).toMatchObject({ isResting: true, people: [{}, { may: ['let_run', 'take_out'] }] })
    expect(await flow.takeOut(id('appa'))).toBe(false)
    expect(backend.asked.some(({ name }) => name === 'removeMember')).toBe(false)
    await expect.poll(() => seen().isResting).toBe(false)
    expect(await flow.takeOut(id('appa'))).toBe(true)
    flow.close()
  })
})
