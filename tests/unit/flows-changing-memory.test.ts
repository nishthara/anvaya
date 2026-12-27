import { describe, expect, it } from 'vitest'
import { createChangingMemory, mayBeSaved } from '../../web/src/flows/changing-memory'
import { no, scripted, yes } from '../support/flows'

const post = { kind: 'post', id: 'the-post', post: {}, turn: null, letter: null, media: null }
const picture = { kind: 'media', id: 'the-picture', post: null, turn: null, letter: null, media: {} }
const MEMORY = {
  ...{ id: 'beach', owner: { personId: 'arjun', name: 'Arjun' }, title: 'The beach', text: 'We swam.', happened: null },
  ...{ circles: ['home'], things: [post, picture], someForOthers: false, changed: false, changedAt: 'then' },
}
const CIRCLES = [
  { id: 'home', name: 'Raman family', members: [] },
  { id: 'cousins', name: 'Cousins', members: [] },
]
const NEW = new File(['made up'], 'mango.jpg', { type: 'image/jpeg' })

async function opened(answers: object = {}) {
  const {
    answers: now,
    asked,
    call,
  } = scripted({
    ...{ seeProfile: yes({ id: 'arjun' }), seeCircles: yes({ items: CIRCLES, next: null }), seeMemory: yes(MEMORY) },
    startMedia: yes({ mediaId: 'the-new-one', uploadUrl: 'https://files.example' }),
    finishMedia: yes({ id: 'the-new-one', status: 'ready' }),
    changeMemory: yes(MEMORY),
    ...answers,
  })
  const flow = createChangingMemory({ call, put: () => Promise.resolve(true), memoryId: 'beach' as never })
  await flow.open()
  const seen = () => {
    const state = flow.now()
    if (state.show !== 'ready') throw new Error(`It shows ${state.show}`)
    return state.data
  }
  const sent = () => asked.filter(({ name }) => name === 'changeMemory').map(({ input }) => input)
  return { flow, seen, sent, answers: now, asked }
}

describe('changing a memory of one’s own', () => {
  it('says who has it, and saves only once something is different', async () => {
    const { flow, seen, sent } = await opened()
    expect(seen()).toMatchObject({ who: { is: 'shared', circles: ['Raman family'] }, isChanged: false })
    expect(await flow.save()).toBe(false)
    flow.call('The beach at noon')
    flow.happenedIn({ year: 1996 })
    flow.takeOut('the-post')
    expect(seen()).toMatchObject({ things: [{ id: 'the-picture' }], hasRemoved: true, isChanged: true })
    flow.add([NEW])
    expect(await flow.save()).toBe(true)
    const things = [
      { kind: 'media', id: 'the-picture' },
      { kind: 'media', id: 'the-new-one' },
    ]
    const words = { title: 'The beach at noon', text: 'We swam.', happened: { year: 1996 } }
    expect(sent()).toEqual([{ memoryId: 'beach', ...words, things, changedAt: 'then' }])
    flow.close()
  })

  it('has to keep a title', async () => {
    const { flow, seen } = await opened()
    flow.call('  ')
    expect(mayBeSaved(seen())).toBe(false)
    flow.close()
  })

  it('isn’t sent with a year still to come', async () => {
    const { flow, seen, sent } = await opened()
    flow.happenedIn({ year: 9999 })
    expect(mayBeSaved(seen())).toBe(false)
    expect(await flow.save()).toBe(false)
    expect(sent()).toEqual([])
    flow.happenedIn({ year: 1962 })
    expect(await flow.save()).toBe(true)
    flow.close()
  })

  it('changed on another phone, it shows that and keeps what they typed here', async () => {
    const { flow, seen, sent, answers } = await opened({ changeMemory: no('look_again') })
    flow.write('We swam all day.')
    answers.seeMemory = yes({ ...MEMORY, title: 'The long beach', changedAt: 'now' })
    expect(await flow.save()).toBe(false)
    expect(seen()).toMatchObject({ title: 'The long beach', words: 'We swam all day.', trouble: 'look_again' })
    answers.changeMemory = yes(MEMORY)
    expect(await flow.save()).toBe(true)
    expect(sent().at(-1)).toMatchObject({ title: 'The long beach', text: 'We swam all day.', changedAt: 'now' })
    // What is in it wasn't touched, so nothing is said about it.
    expect(sent().at(-1)).not.toHaveProperty('things')
    flow.close()
  })

  it('puts no picture in twice when only the answer was lost', async () => {
    const { flow, seen, answers } = await opened({ changeMemory: no('offline') })
    flow.add([NEW])
    expect(await flow.save()).toBe(false)
    expect(seen()).toMatchObject({ trouble: 'offline', files: [{ kind: 'picture' }] })
    const there = { ...picture, id: 'the-new-one' }
    answers.seeMemory = yes({ ...MEMORY, things: [post, picture, there], changedAt: 'now' })
    answers.changeMemory = no('look_again')
    await flow.save()
    expect(seen()).toMatchObject({ files: [], isChanged: false })
    expect(seen().things.map(({ id }) => id)).toEqual(['the-post', 'the-picture', 'the-new-one'])
    flow.close()
  })

  it.each([
    ['left_circle', 'left_circle'],
    ['child_not_allowed_here', 'child_not_allowed'],
    ['storage_full', 'storage_full'],
    ['sign_in_required', 'signed_out'],
  ])('says why nothing has changed: %s', async (error, trouble) => {
    const { flow, seen } = await opened({ changeMemory: no(error) })
    flow.write('We swam all day.')
    expect(await flow.save()).toBe(false)
    expect(seen()).toMatchObject({ trouble, words: 'We swam all day.', saving: false })
    flow.close()
  })

  it('is nothing for somebody else, whoever may read it', async () => {
    const { flow } = await opened({ seeMemory: yes({ ...MEMORY, changedAt: null }) })
    expect(flow.now()).toEqual({ show: 'not_found' })
    flow.close()
  })

  it('covers what others wrote in it while nobody can be asked, and keeps what they typed', async () => {
    const { flow, seen, answers } = await opened()
    flow.write('We swam all day.')
    answers.seeMemory = no('offline')
    flow.kept.look(true)
    await expect.poll(() => flow.now().show).toBe('offline')
    answers.seeMemory = yes(MEMORY)
    await flow.open()
    expect(seen().words).toBe('We swam all day.')
    flow.kept.cover()
    expect(flow.now().show).not.toBe('ready')
    flow.close()
  })

  it('takes nothing out while it can’t ask what is in it by now', async () => {
    const { flow, seen, sent, answers } = await opened()
    flow.takeOut('the-post')
    answers.seeMemory = no('internal')
    expect(await flow.save()).toBe(false)
    expect(sent()).toEqual([])
    expect(seen()).toMatchObject({ hasRemoved: true, saving: false, trouble: 'failed' })
    flow.close()
  })
})
