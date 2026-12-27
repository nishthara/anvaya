import { describe, expect, it, vi } from 'vitest'
import { createCircleSettings } from '../../web/src/flows/circle-settings'
import { no, scripted, yes } from '../support/flows'

const circle = { id: 'home', name: 'Raman family', members: [], withoutChildren: false }
const invited = (id: string) => ({
  id,
  name: 'Suresh',
  invitedBy: null,
  expiresAt: '2027-01-02T10:00:00Z',
  email: null,
})
const open = (items: object[]) => yes({ items, next: null })

async function opened(answers: object = {}) {
  const backend = scripted({ seeCircle: yes(circle), seeInvitations: open([invited('i1'), invited('i2')]), ...answers })
  const flow = createCircleSettings({ call: backend.call, circleId: 'home' as never })
  await flow.open()
  const seen = () => {
    const now = flow.now()
    if (now.show !== 'ready') throw new Error(`It shows ${now.show}`)
    return now.data
  }
  return { backend, flow, seen }
}

describe('invitations, the name, and a circle without children', () => {
  it('takes one invitation back, and it goes from the list', async () => {
    const { backend, flow, seen } = await opened({ takeBackInvitation: yes({ done: true }) })
    expect(seen().invitations.map(({ id }) => id)).toEqual(['i1', 'i2'])
    backend.answers.seeInvitations = open([invited('i2')])
    expect(await flow.takeBack('i1' as never)).toBe(true)
    expect(backend.asked).toContainEqual({
      name: 'takeBackInvitation',
      input: { circleId: 'home', invitationId: 'i1' },
    })
    expect(seen()).toMatchObject({ invitations: [{ id: 'i2' }], doing: { is: 'done', what: 'takeBack' } })
    flow.close()
  })

  it('a second quick tap takes back nothing more, though the next invitation stands there now', async () => {
    const { backend, flow, seen } = await opened({ takeBackInvitation: yes({ done: true }) })
    backend.answers.seeInvitations = open([invited('i2')])
    const first = flow.takeBack('i1' as never)
    await vi.waitUntil(() => seen().invitations.length === 1)
    expect(await flow.takeBack('i2' as never)).toBe(false)
    expect(await first).toBe(true)
    expect(backend.times('takeBackInvitation')).toBe(1)
    flow.close()
  })

  it('rests when a new invitation comes in above the others, and goes on saying what was done', async () => {
    const renamed = { changeCircle: yes({ ...circle, name: 'Our home' }), takeBackInvitation: yes({ done: true }) }
    const { backend, flow, seen } = await opened(renamed)
    expect(await flow.rename('Our home')).toBe(true)
    backend.answers.seeInvitations = open([invited('new'), invited('i1'), invited('i2')])
    flow.kept.look(true)
    await vi.waitUntil(() => seen().invitations.length === 3)
    expect(seen()).toMatchObject({ doing: { is: 'done', what: 'rename' }, isResting: true })
    expect(await flow.takeBack('new' as never)).toBe(false)
    expect(backend.times('takeBackInvitation')).toBe(0)
    await vi.waitUntil(() => !seen().isResting)
    expect(await flow.takeBack('i1' as never)).toBe(true)
    flow.close()
  })

  it('rests when the first invitation pushes down what stands below it', async () => {
    const { backend, flow, seen } = await opened({ seeInvitations: open([]), changeCircle: yes(circle) })
    backend.answers.seeInvitations = open([invited('i1')])
    flow.kept.look(true)
    await vi.waitUntil(() => seen().invitations.length === 1)
    expect(seen().isResting).toBe(true)
    expect(await flow.rename('Our home')).toBe(false)
    expect(backend.times('changeCircle')).toBe(0)
    flow.close()
  })

  it('a second quick tap doesn’t let children in again', async () => {
    const { backend, flow, seen } = await opened({ changeCircle: yes({ ...circle, withoutChildren: true }) })
    backend.answers.seeCircle = yes({ ...circle, withoutChildren: true })
    const first = flow.keepChildrenOut(true)
    await vi.waitUntil(() => seen().circle.withoutChildren)
    expect(await flow.keepChildrenOut(false)).toBe(false)
    expect(await first).toBe(true)
    expect(backend.times('changeCircle')).toBe(1)
    flow.close()
  })

  it('one they answered meanwhile isn’t called taken back', async () => {
    const { backend, flow, seen } = await opened({ takeBackInvitation: no('not_found') })
    backend.answers.seeInvitations = open([])
    expect(await flow.takeBack('i1' as never)).toBe(false)
    expect(seen()).toMatchObject({ invitations: [], doing: { is: 'refused', what: 'takeBack', why: 'not_found' } })
    flow.close()
  })

  it('saves another name, and sends nothing for the same one or an empty one', async () => {
    const { backend, flow, seen } = await opened({ changeCircle: yes({ ...circle, name: 'Our family' }) })
    expect(await flow.rename(' Raman family ')).toBe(false)
    expect(await flow.rename('  ')).toBe(false)
    expect(backend.times('changeCircle')).toBe(0)
    backend.answers.seeCircle = yes({ ...circle, name: 'Our family' })
    expect(await flow.rename(' Our family ')).toBe(true)
    expect(backend.asked).toContainEqual({ name: 'changeCircle', input: { circleId: 'home', name: 'Our family' } })
    expect(seen()).toMatchObject({ circle: { name: 'Our family' }, doing: { is: 'done', what: 'rename' } })
    flow.close()
  })

  it('keeps children out, and at no connection nothing has changed', async () => {
    const { backend, flow, seen } = await opened({ changeCircle: no('offline') })
    expect(await flow.keepChildrenOut(true)).toBe(false)
    expect(backend.asked).toContainEqual({ name: 'changeCircle', input: { circleId: 'home', withoutChildren: true } })
    expect(seen()).toMatchObject({ circle: { withoutChildren: false }, doing: { is: 'refused', why: 'offline' } })
    flow.close()
  })
})
