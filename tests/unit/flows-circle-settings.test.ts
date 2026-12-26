import { describe, expect, it } from 'vitest'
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
