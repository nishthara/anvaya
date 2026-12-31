import { describe, expect, it } from 'vitest'
import { createAskingBack, createTakenDown, createTakingDown, whatToAsk } from '../../web/src/flows/taking-down'
import { no, scripted, yes } from '../support/flows'

const list = (...items: unknown[]) => yes({ items, next: null })
const done = yes({ done: true })
const circle = (id: string, role: string) => ({
  id,
  name: `The ${id}`,
  members: [{ id: 'meera', name: 'Meera', role }],
})
const kuttima = (parent: string) => ({ id: 'k', name: 'Kuttima', parents: [{ personId: parent }] })
/** One answer after the other, and then the last one again. */
const inTurn = (answers: object, name: string, ...turns: unknown[]) => {
  Object.defineProperty(answers, name, { get: () => (turns.length > 1 ? turns.shift() : turns[0]) })
}
const ALL = ['family', 'cousins', 'office']

/** Kuttima is allowed in the family's circle and in the cousins'. In the office there is somebody else's child. */
async function looksAt(answers: object = {}, kind = 'post', whose = ['meera', 'meera', 'appa'], circleIds = ALL) {
  const backend = scripted({
    seeProfile: yes({ id: 'meera', name: 'Meera' }),
    seeCircles: list(
      circle('family', 'core'),
      circle('cousins', 'member'),
      circle('office', 'core'),
      circle('gym', 'core'),
    ),
    ...answers,
  })
  const children = whose.map((parent) => list(kuttima(parent)))
  inTurn(backend.answers, 'seeCircleChildren', ...children)
  const flow = createTakingDown(backend.call, { kind, id: 'thing' } as never, circleIds as never)
  await flow.open()
  return { ...backend, flow }
}

describe('taking something out of a circle', () => {
  it('is for a parent whose child is there, and for whoever runs it, only where it is shown', async () => {
    const { flow } = await looksAt()
    expect(flow.now()).toMatchObject({
      show: 'ready',
      data: {
        places: [
          { circleId: 'family', since: 'child' },
          { circleId: 'family', since: 'runs' },
          { circleId: 'cousins', since: 'child' },
          { circleId: 'office', since: 'runs' },
        ],
      },
    })
  })

  it('of a question or a story is only for a parent, and goes one way', async () => {
    const { flow, asked } = await looksAt({ takeDown: done }, 'turn')
    const { places } = (flow.now() as { data: { places: { circleId: string; since: string }[] } }).data
    expect(places.map(({ circleId, since }) => [circleId, since])).toEqual([
      ['family', 'child'],
      ['cousins', 'child'],
    ])
    expect(await flow.take('family' as never, 'child')).toBe(true)
    const what = { kind: 'turn', id: 'thing' }
    expect(asked).toContainEqual({ name: 'takeDown', input: { circleId: 'family', what } })
  })

  it('offers nothing to anybody else', async () => {
    const { flow } = await looksAt({}, 'post', ['appa'], ['cousins'])
    expect(flow.now()).toMatchObject({ data: { places: [] } })
  })

  it('goes the way of a parent, or of whoever runs it', async () => {
    const answers = { takeDown: done, takeOutPost: done, takeOutMemory: done }
    const { flow, asked } = await looksAt(answers)
    expect(await flow.take('family' as never, 'child')).toBe(true)
    expect(flow.now()).toMatchObject({ data: { takenFrom: 'family', doing: 'nothing', trouble: null } })
    expect(asked).toContainEqual({
      name: 'takeDown',
      input: { circleId: 'family', what: { kind: 'post', id: 'thing' } },
    })
    await flow.take('office' as never, 'runs')
    expect(asked).toContainEqual({ name: 'takeOutPost', input: { circleId: 'office', postId: 'thing' } })
    // In one circle both are true, and only what they said counts.
    const both = await looksAt(answers)
    await both.flow.take('family' as never, 'runs')
    expect(both.asked).toContainEqual({ name: 'takeOutPost', input: { circleId: 'family', postId: 'thing' } })
    expect(both.times('takeDown')).toBe(0)
    const memory = await looksAt(answers, 'memory')
    await memory.flow.take('office' as never, 'runs')
    expect(memory.asked).toContainEqual({ name: 'takeOutMemory', input: { circleId: 'office', memoryId: 'thing' } })
  })

  it.each(['too_many_tries', 'not_found', 'offline'])('says why it is still there: %s', async (error) => {
    const { flow } = await looksAt({ takeDown: no(error) })
    expect(await flow.take('family' as never, 'child')).toBe(false)
    expect(flow.now()).toMatchObject({ data: { takenFrom: null, trouble: error } })
  })
})

it('what they took out is read again after their yes', async () => {
  const line = { id: 'down', kind: 'post', isAskedFor: true }
  const { call, asked, answers } = scripted({ letItBack: done })
  inTurn(answers, 'seeTakenDown', list(line), list())
  const flow = createTakenDown(call)
  await flow.open()
  expect(flow.now()).toMatchObject({ data: { things: [line] } })
  expect(await flow.letItBack('down' as never)).toBe(true)
  expect(asked).toContainEqual({ name: 'letItBack', input: { takenDownId: 'down' } })
  // It keeps its place until the page is opened again.
  expect(flow.now()).toMatchObject({ data: { things: [{ id: 'down', isOver: true }], trouble: null } })
})

describe('opening it before they decide', () => {
  const line = { id: 'down', kind: 'post', isAskedFor: true, mayOpen: true }
  const seen = { text: 'The garden', media: [] }
  const opensWith = async (answer: unknown, ...lists: unknown[]) => {
    const backend = scripted({ openTakenDown: answer, letItBack: done })
    inTurn(backend.answers, 'seeTakenDown', list(line), ...lists)
    const flow = createTakenDown(backend.call)
    await flow.open()
    await flow.openIt('down' as never)
    return { ...backend, flow }
  }

  it('shows it as it was, until it may not be seen any more', async () => {
    const { flow } = await opensWith(yes(seen), list({ ...line, mayOpen: false }))
    expect(flow.now()).toMatchObject({ data: { opened: { id: 'down', ...seen }, doing: 'nothing', trouble: null } })
    await flow.open()
    expect(flow.now()).toMatchObject({ data: { things: [{ id: 'down', isOver: false }], opened: null } })
  })

  it('it goes with their yes', async () => {
    const { flow } = await opensWith(yes(seen), list())
    await flow.letItBack('down' as never)
    expect(flow.now()).toMatchObject({ data: { things: [{ id: 'down', isOver: true }], opened: null } })
  })

  it('when it can’t be opened any more, the list is read again', async () => {
    const { flow } = await opensWith(no('not_found'), list({ ...line, mayOpen: false }))
    expect(flow.now()).toMatchObject({ data: { things: [{ mayOpen: false }], opened: null, trouble: 'not_found' } })
  })

  it('asks for nothing where it may not be opened', async () => {
    const { call, asked } = scripted({ seeTakenDown: list({ ...line, mayOpen: false }) })
    const flow = createTakenDown(call)
    await flow.open()
    await flow.openIt('down' as never)
    expect(asked.map(({ name }) => name)).toEqual(['seeTakenDown'])
  })
})

describe('asking for it back', () => {
  const line = { id: 'down', circleId: 'family', mayReturn: false, hasAsked: false, admins: 'not_asked' }

  it.each([
    [{}, { them: true, admins: true }],
    [{ hasAsked: true }, { them: false, admins: true }],
    [{ admins: 'closed' }, { them: true, admins: false }],
    [{ mayReturn: true }, { them: false, admins: false }],
  ])('offers only what is left: %j', (more, offers) => {
    expect(whatToAsk({ ...line, ...more } as never)).toEqual(offers)
  })

  it('asks them, and an admin', async () => {
    const { call, asked, answers } = scripted({ askForItBack: done })
    inTurn(answers, 'askAdminsAboutIt', no('too_many_tries'), no('look_again'), done)
    const flow = createAskingBack(call, 'down' as never)
    await flow.ask()
    expect(flow.now()).toEqual({ doing: 'asked', trouble: null })
    await flow.askAdmins()
    expect(flow.now()).toEqual({ doing: 'nothing', trouble: 'too_many_tries' })
    await flow.askAdmins()
    expect(flow.now()).toEqual({ doing: 'nothing', trouble: 'changed' })
    await flow.askAdmins()
    expect(flow.now()).toEqual({ doing: 'asked_admins', trouble: null })
    expect(asked.at(-1)).toEqual({ name: 'askAdminsAboutIt', input: { takenDownId: 'down', letsAnAdminSeeIt: true } })
  })
})
