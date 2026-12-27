import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isReadyToPost } from '../../web/src/flows'
import { no, yes } from '../support/flows'
import { named, delivery, letter, person, list, posting, to } from '../support/one-reader'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-26T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('a letter to one person', () => {
  it('is for everybody until they choose otherwise', async () => {
    const { flow, now } = await posting()
    expect(now()).toMatchObject({ to: 'everybody', reader: null })
    flow.write('Hello')
    expect(isReadyToPost(now())).toBe(true)
    flow.sendTo('one')
    expect(now().readers.map(({ name }) => name)).toEqual(['Paati', 'meera', 'suresh', 'ravi', 'thatha', 'chithi'])
    // Nobody is chosen yet.
    expect(isReadyToPost(now())).toBe(false)
    flow.chooseReader('kamala' as never)
    expect(now().reader).toMatchObject({ personId: 'kamala', name: 'Paati', may: 'yes' })
    expect(isReadyToPost(now())).toBe(true)
    flow.sendTo('everybody')
    expect(now()).toMatchObject({ to: 'everybody', reader: null })
  })

  it('has that person chosen already when they came from them', async () => {
    const { now } = await posting({}, { circleId: 'home', personId: 'kamala' })
    expect(now()).toMatchObject({ to: 'one', chosen: ['home'], reader: { personId: 'kamala' } })
  })

  it('goes as a letter now, on a day and by slow post, never as a post', async () => {
    for (const [when, sendAs] of [
      [{ is: 'now' }, 'now'],
      [{ is: 'day', day: '2026-12-31' }, { at: new Date('2026-12-31T09:00').toISOString() }],
      [{ is: 'day', day: '2026-12-31', hour: 18 }, { at: new Date('2026-12-31T18:00').toISOString() }],
      [{ is: 'day', day: '2026-12-31', hour: 0 }, { at: new Date('2026-12-31T00:00').toISOString() }],
      [{ is: 'slow_post' }, 'post'],
    ] as const) {
      const { flow, sent, posted } = await posting({}, { circleId: 'home', personId: 'kamala' })
      flow.write('Happy birthday')
      flow.when(when)
      await flow.send()
      expect(sent()).toMatchObject([{ circleId: 'home', to: to('kamala'), text: 'Happy birthday', sendAs }])
      expect(posted()).toBe(0)
      expect(flow.now()).toMatchObject({
        ...{ show: 'shared', things: [{ kind: 'letter', id: 'l1', only: { status: 'landed' } }] },
      })
    }
  })

  it('names whoever it went to, also when they tapped somebody else meanwhile', async () => {
    const { flow } = await posting({}, { circleId: 'home', personId: 'kamala' })
    flow.write('Hello')
    const going = flow.send()
    flow.chooseReader('meera' as never)
    await going
    expect(flow.now()).toMatchObject({ show: 'shared', reader: { name: 'Paati' } })
  })

  it('takes a voice, a picture and paper along', async () => {
    const { flow, sent } = await posting({}, { circleId: 'home', personId: 'kamala' })
    await flow.record()
    await vi.advanceTimersByTimeAsync(2000)
    await flow.stop()
    const picture = () => new File(['a picture'], 'mango.jpg', { type: 'image/jpeg' })
    flow.add([picture()], 'picture')
    flow.add([picture()], 'page')
    await flow.send()
    expect(sent()).toMatchObject([{ to: to('kamala'), text: null, mediaIds: ['m1', 'm2', 'm3'] }])
  })

  it('goes to one circle only, and forgets whoever is not in the next one', async () => {
    const { flow, now, sent } = await posting()
    flow.choose('cousins' as never)
    flow.sendTo('one')
    expect(now().chosen).toEqual(['home'])
    flow.chooseReader('kamala' as never)
    flow.choose('cousins' as never)
    expect(now()).toMatchObject({ chosen: ['cousins'], to: 'one', reader: null })
    flow.chooseReader('meera' as never)
    flow.choose('home' as never)
    expect(now().reader).toMatchObject({ personId: 'meera' })
    flow.write('Hello')
    await flow.send()
    expect(sent()).toMatchObject([{ circleId: 'home', to: to('meera') }])
  })

  it('never goes to everybody instead, when its circle or its reader is taken away', async () => {
    const { flow, now, sent, posted } = await posting({}, { circleId: 'home', personId: 'kamala' })
    flow.write('Only for you')
    flow.choose('home' as never)
    flow.choose('cousins' as never)
    expect(now().reader).toBeNull()
    await flow.send()
    expect([sent(), posted()]).toEqual([[], 0])
  })

  it('cannot turn to one person once some circle has its letter', async () => {
    let times = 0
    const answers = { sendLetter: yes(letter({ to: null })) }
    const { flow, backend, now, sent } = await posting(answers)
    flow.choose('cousins' as never)
    flow.when({ is: 'slow_post' })
    flow.write('Hello')
    Object.defineProperty(backend.answers, 'sendLetter', {
      get: () => ((times += 1) > 1 ? no('offline') : yes(letter({ to: null }))),
    })
    await flow.send()
    expect(now().sentTo).toEqual(['home'])
    flow.sendTo('one')
    expect(now().to).toBe('everybody')
    expect(sent()).toHaveLength(2)
  })
})

describe('somebody of whom they have not said that it is them', () => {
  const start = { circleId: 'home', personId: 'suresh' }
  const waits = letter({ to: named('suresh'), deliveries: [delivery('suresh', 'waits_for_you')] })
  const said = (confirmed: string) => ({ changeRelationship: yes(person('suresh', { confirmed })) })

  it('is asked about there, and the letter can go and wait', async () => {
    const { flow, now, backend } = await posting(
      { ...said('yes'), sendLetter: yes(waits), seeLetter: yes(waits) },
      start,
    )
    expect(now().reader).toMatchObject({ may: 'ask' })
    flow.write('Hello')
    await flow.send()
    expect(flow.now()).toMatchObject({
      show: 'shared',
      reader: { may: 'ask' },
      things: [{ only: { status: 'waits_for_you' } }],
    })
    backend.answers.seeLetter = yes(letter({ to: named('suresh'), deliveries: [delivery('suresh')] }))
    await flow.isThem(true)
    expect(backend.asked.find(({ name }) => name === 'changeRelationship')?.input).toEqual({
      ...{ circleId: 'home', personId: 'suresh', isThem: true },
    })
    expect(flow.now()).toMatchObject({ reader: { may: 'yes' }, things: [{ only: { status: 'landed' } }] })
  })

  it('gets nothing after a no', async () => {
    const { flow, now, sent } = await posting(said('no'), start)
    flow.write('Hello')
    await flow.isThem(false)
    expect(now()).toMatchObject({ reader: { may: 'no' }, trouble: null })
    expect(now().readers.find(({ personId }) => personId === ('suresh' as never))).toMatchObject({ may: 'no' })
    expect(isReadyToPost(now())).toBe(false)
    await flow.send()
    expect(sent()).toEqual([])
  })

  it('can still be them after a no that was a mistake, while the page is open', async () => {
    const { flow, backend, now, sent } = await posting(said('no'), start)
    await flow.isThem(false)
    expect(now().reader).toMatchObject({ may: 'no', wasNoHere: true })
    backend.answers.changeRelationship = yes(person('suresh', { confirmed: 'yes' }))
    await flow.isThem(true)
    expect(now().reader).toMatchObject({ may: 'yes', wasNoHere: false })
    flow.write('Hello')
    await flow.send()
    expect(sent()).toMatchObject([{ to: to('suresh') }])
  })

  it('is not asked about anew after a no from another day', async () => {
    const { now } = await posting({}, { circleId: 'home', personId: 'ravi' })
    expect(now().reader).toMatchObject({ may: 'no', wasNoHere: false })
  })

  it('is asked about once more when the answer never arrived', async () => {
    const { flow, now } = await posting({}, start)
    await flow.isThem(true)
    expect(now()).toMatchObject({ reader: { may: 'ask' }, notAnswered: true, answering: false })
  })

  it.each([
    ['said_not_them', 'no'],
    ['you_blocked_them', 'blocked'],
  ])('says so when the backend knows better: %s', async (error, may) => {
    const { flow, now } = await posting({ sendLetter: no(error) }, { circleId: 'home', personId: 'kamala' })
    flow.write('Hello')
    await flow.send()
    expect(now()).toMatchObject({ reader: { may }, trouble: null, words: 'Hello', sending: false })
    expect(isReadyToPost(now())).toBe(false)
  })
})

it('for a child waits its ten minutes, and needs the yes of every parent', async () => {
  const child = { id: 'kuttima', name: 'Kuttima' }
  const places = list([{ circleId: 'home', isAllowed: false, saidYes: true, waitsFor: [named('meera')] }])
  const opensAt = '2026-12-26T10:10:00Z'
  const { flow, backend, now, sent } = await posting(
    {
      ...{ seeChildren: list([child]), seeChildCircles: places, seeParents: list([]) },
      sendLetter: no('child_not_allowed_here'),
    },
    { circleId: 'home', personId: 'kamala', childId: 'kuttima' },
  )
  flow.write('Your first drawing')
  await flow.send()
  expect(now()).toMatchObject({ trouble: 'child_not_allowed', notAllowed: [{ waitsFor: [{ personId: 'meera' }] }] })
  backend.answers.sendLetter = yes(letter({ opensAt, deliveries: [delivery('kamala', 'on_its_way')] }))
  await flow.send()
  expect(sent().at(-1)).toMatchObject({ to: to('kamala'), forChildId: 'kuttima' })
  expect(flow.now()).toMatchObject({ things: [{ waits: [{ circleId: 'home', opensAt }] }] })
})
