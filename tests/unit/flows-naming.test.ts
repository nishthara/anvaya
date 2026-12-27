import { describe, expect, it } from 'vitest'
import { createCircle } from '../../web/src/flows/circle'
import { no, scripted, yes } from '../support/flows'

const RAMAN = 'raman' as never

async function openCircle(more: object) {
  const circle = (callName: string | null) =>
    yes({ id: 'circle', members: [{ id: 'raman', name: 'Raman', callName, joined: false }] })
  const backend = scripted({
    ...{ seeProfile: yes({ id: 'arjun' }), seeCircle: circle(null) },
    ...{ seeCircleTimeline: yes({ items: [], next: null }), seeCircleChildren: yes({ items: [], next: null }) },
    ...more,
  })
  const flow = createCircle({ call: backend.call, circleId: 'circle' as never, everyMs: 1000 })
  await flow.open()
  const now = () => (flow.now() as { data: { circle: { members: object[] }; named: unknown } }).data
  const sent = (name: string) => backend.asked.filter((one) => one.name === name).map(({ input }) => input)
  return { backend, flow, now, sent, circle }
}

describe('what they call somebody', () => {
  it('is kept, and shown at once', async () => {
    const { backend, flow, now, sent, circle } = await openCircle({ changeRelationship: yes({}) })
    expect(now().named).toBeNull()
    backend.answers.seeCircle = circle('Appa')
    const saving = flow.callThem(RAMAN, ' Appa ')
    expect(now().named).toEqual({ personId: 'raman', what: 'call', is: 'working' })
    expect(await flow.callThem(RAMAN, 'Dad')).toBe(false)
    expect(await flow.correct(RAMAN, { name: 'Dad', language: 'en-IN' })).toBe(false)
    expect(await saving).toBe(true)
    expect(now()).toMatchObject({ named: { is: 'saved' }, circle: { members: [{ callName: 'Appa' }] } })
    expect(sent('changeRelationship')).toEqual([{ circleId: 'circle', personId: 'raman', callName: 'Appa' }])
    expect(sent('changeMember')).toEqual([])
    flow.close()
  })

  it('goes when the field is empty', async () => {
    const { flow, sent } = await openCircle({ changeRelationship: yes({}) })
    expect(await flow.callThem(RAMAN, '  ')).toBe(true)
    expect(sent('changeRelationship')).toEqual([{ circleId: 'circle', personId: 'raman', callName: null }])
    flow.close()
  })

  it('is refused here when it can be no name, and nobody is asked', async () => {
    const { flow, now, sent } = await openCircle({ changeRelationship: yes({}) })
    expect(await flow.callThem(RAMAN, 'www.example.com')).toBe(false)
    expect(now().named).toEqual({ personId: 'raman', what: 'call', is: 'name' })
    expect(sent('changeRelationship')).toEqual([])
    flow.close()
  })
})

describe("the name and language of somebody who hasn't joined", () => {
  it('are corrected together', async () => {
    const { flow, now, sent } = await openCircle({ changeMember: yes({}) })
    expect(await flow.correct(RAMAN, { name: ' Raman K ', language: 'ta-IN' })).toBe(true)
    expect(sent('changeMember')).toEqual([
      { circleId: 'circle', personId: 'raman', name: 'Raman K', language: 'ta-IN' },
    ])
    expect(now().named).toEqual({ personId: 'raman', what: 'about', is: 'saved' })
    flow.close()
  })

  it('go alone when only one of them was changed', async () => {
    const { flow, sent } = await openCircle({ changeMember: yes({}) })
    expect(await flow.correct(RAMAN, { language: 'hi-IN' })).toBe(true)
    expect(await flow.correct(RAMAN, {})).toBe(true)
    expect(sent('changeMember')).toEqual([{ circleId: 'circle', personId: 'raman', language: 'hi-IN' }])
    flow.close()
  })

  it.each(['', ' ', 'www.example.com'])('need a name, and %j is none', async (name) => {
    const { flow, now, sent } = await openCircle({ changeMember: yes({}) })
    expect(await flow.correct(RAMAN, { name, language: 'ta-IN' })).toBe(false)
    expect(now().named).toMatchObject({ is: 'name' })
    expect(sent('changeMember')).toEqual([])
    flow.close()
  })

  it.each([
    ['not_found', 'not_found', 2],
    ['offline', 'offline', 1],
    ['invalid_request', 'failed', 1],
  ])('say so when it could not be: %s', async (error, is, looked) => {
    const { backend, flow, now } = await openCircle({ changeMember: no(error) })
    expect(await flow.correct(RAMAN, { name: 'Raman K', language: 'ta-IN' })).toBe(false)
    expect(now().named).toMatchObject({ is })
    // Whoever has joined meanwhile is shown as they are now.
    expect(backend.times('seeCircle')).toBe(looked)
    flow.close()
  })
})
